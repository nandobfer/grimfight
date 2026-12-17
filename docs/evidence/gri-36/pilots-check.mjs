// GRI-36 evidence: the three rig atlas pilots (Dranho, Iago, Zombie) in /preview and in real fights.
//
//   GF_URL=http://127.0.0.1:7156/ GF_OUT=<dir> node pilots-check.mjs
//
// Runs against the Vite dev server of this branch. It imports the game registries from the dev
// server (/src/...) to build fixed rosters, so it only runs on a checkout that has GRI-36.
//
// 1. Preview: /preview/creature-<pilot> (legacy | atlas) and /preview/creature-pilotos (every rig
//    atlas of the manifest side by side, each with five actions in four directions). Captures 1x, 2x and 4x, steps paused animations frame by frame, realigns
//    on frame 1 and on the impact, and checks that every compared animation has all its frames.
// 2. Load: loads each pilot's legacy visual and atlas N times in a probe scene of the running game
//    (cache-busting URLs) and records the time from load start to texture ready, plus the RGBA page.
// 3. Battle (atlas): pilots and legacy creatures together. Records texture, initial frame, size,
//    origin, Arcade body and depth rule of every unit before and during the fight, the animations
//    played, the textures and animation definitions per pilot (repeats must not add any), and a
//    controlled attack of Iago and the zombie (impact callback once, on the configured frame).
// 4. Battle cost: per pilot, the same fixed fight with the atlas and with the legacy visual (switched
//    through the debug menu, which reloads the page). Only consecutive frames in `fighting` with the
//    whole reference roster alive count; each phase reports its frame count and broken segments.
// 5. Reversal: the debug menu switches the pilots to their legacy visual and back; the saved run
//    (localStorage run keys) and the hydrated run (floor, gold, lives, team, bench) must not change.
import { chromium } from "playwright"
import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import os from "node:os"

const URL = process.env.GF_URL ?? "http://127.0.0.1:7156/"
const OUT = process.env.GF_OUT ?? dirname(fileURLToPath(import.meta.url))
const LOAD_RUNS = Number(process.env.GF_LOAD_RUNS ?? 7)
const COST_SECONDS = Number(process.env.GF_COST_SECONDS ?? 20)
const COPIES = Number(process.env.GF_COPIES ?? 6)
/** Minimum frames of one contiguous reference segment for a cost sample to count. */
const MIN_COST_FRAMES = Number(process.env.GF_MIN_COST_FRAMES ?? 60)
/** Arcade body of every creature at base scale: the full 64x64 frame, no offset. */
const EXPECTED_BODY = "64x64@0,0"
const LPC_FRAMES_PER_ROW = 13
const CHECK_LAHERCE = process.env.GF_CREATURE === "laherce"
mkdirSync(OUT, { recursive: true })

/** Every rig atlas the manifest lists: /preview/creature-pilotos shows all of them in any mode. */
const RIG_ATLASES = [
    { name: "dranho", kind: "character", legacy: { path: "spritesheets/characters/dranho.svg", layout: "svg" }, atlas: { png: "spritesheets/characters/dranho.png", json: "spritesheets/characters/dranho.json" } },
    { name: "iago", kind: "character", legacy: { path: "spritesheets/characters/iago.svg", layout: "svg" }, atlas: { png: "spritesheets/characters/iago.png", json: "spritesheets/characters/iago.json" } },
    { name: "zombie", kind: "monster", legacy: { path: "spritesheets/monsters/zombie.png", layout: "lpc" }, atlas: { png: "spritesheets/monsters/zombie-rig.png", json: "spritesheets/monsters/zombie-rig.json" } },
    { name: "laherce", kind: "character", legacy: { path: "spritesheets/characters/laherce.png", layout: "lpc" }, atlas: { png: "spritesheets/characters/laherce-rig.png", json: "spritesheets/characters/laherce-rig.json" } },
]
/** Creatures this run checks in battle and reversal: the GRI-36 pilots, plus Laherce in her mode. */
const PILOTS = RIG_ATLASES.filter(({ name }) => CHECK_LAHERCE || name !== "laherce")
const measuredPilots = CHECK_LAHERCE ? PILOTS.filter(({ name }) => name === "laherce") : PILOTS
/** Atlases that must be in the collective route: the pilots, plus GF_REQUIRED_ATLASES (e.g. `megumin` for GRI-50). */
const REQUIRED_ATLASES = [...new Set([...PILOTS.map((pilot) => pilot.name), ...(process.env.GF_REQUIRED_ATLASES?.split(",").filter(Boolean) ?? [])])]
const LEGACY_KEY = "legacy-creature-visuals"
const RUN_KEYS = ["progress", "characters", "bench", "store", "runjournal"]

let stage = "start"
const log = (...args) => {
    stage = args.join(" ")
    console.log(new Date().toISOString(), ...args)
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const median = (values) => {
    const sorted = [...values].sort((a, b) => a - b)
    return sorted.length ? sorted[Math.floor(sorted.length / 2)] : null
}
const percentile = (values, p) => {
    const sorted = [...values].sort((a, b) => a - b)
    return sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : null
}
const round = (value, digits = 2) => (value == null ? null : Math.round(value * 10 ** digits) / 10 ** digits)

const browser = await chromium.launch({ executablePath: process.env.GF_CHROME || undefined, args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] })
const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } })
const problems = []
const evidence = {
    url: URL,
    checkedAt: new Date().toISOString(),
    environment: { platform: `${os.type()} ${os.release()}`, cpus: os.cpus().length, cpu: os.cpus()[0]?.model, browser: `chromium ${browser.version()}`, viewport: "1600x1000", renderer: "WebGL (SwiftShader, headless)" },
}

/** The pilots view at 2x is wider than the game viewport: the preview gets a wider window. */
const previewContext = await browser.newContext({ viewport: { width: 2200, height: 1100 } })

async function openPage(target = context) {
    const page = await target.newPage()
    page.setDefaultNavigationTimeout(120000)
    if (CHECK_LAHERCE) page.setDefaultTimeout(120000)
    page.on("pageerror", (error) => problems.push(`pageerror (${stage}): ${error}${process.env.GF_STACK ? `\n${error.stack}` : ""}`))
    page.on("console", (message) => {
        const severe = message.type() === "error" || message.type() === "warning"
        if (severe && /Frame missing|already in use|Failed to process file|not found|__MISSING|texture|atlas|frame|Missing creature animation/i.test(message.text())) problems.push(`console ${message.type()}: ${message.text()}`)
    })
    page.on("response", (response) => {
        if (response.status() >= 400) problems.push(`HTTP ${response.status()} ${response.url()}`)
    })
    await page.addInitScript(() => {
        const games = []
        Object.defineProperty(Object.prototype, "removeCanvas", {
            configurable: true,
            set(value) {
                Object.defineProperty(this, "removeCanvas", { value, writable: true, configurable: true, enumerable: true })
                if (this.textures && this.anims && this.scene) games.push(this)
            },
        })
        Object.defineProperty(window, "__gri36Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
    })
    return page
}

async function startNewRun(page) {
    await page.goto(URL)
    await page.getByRole("button", { name: "Nova Masmorra" }).click()
    await waitGame(page)
}

async function waitGame(page) {
    await page.getByRole("button", { name: "Open debug menu" }).waitFor({ timeout: 180000 })
    await page.waitForFunction(() => window.__gri36Game?.scene?.getScene("Game")?.sys?.isActive(), null, { timeout: 60000 })
    await sleep(1500)
}

// ---------------------------------------------------------------------------------------------
// 1. Preview
// ---------------------------------------------------------------------------------------------
async function previewChecks() {
    const page = await openPage(previewContext)
    const result = {}
    const activeScene = () => page.waitForFunction(() => window.__gri36Game?.scene?.getScenes(true)?.[0]?.sys?.isActive(), null, { timeout: 120000 })
    const sprites = () =>
        page.evaluate(() => {
            const scene = window.__gri36Game.scene.getScenes(true)[0]
            return scene.children.list
                .filter((object) => object.type === "Sprite")
                .map((sprite) => ({
                    texture: sprite.texture.key,
                    key: sprite.anims.currentAnim?.key,
                    frame: sprite.anims.currentFrame?.index,
                    textureFrame: sprite.frame?.name,
                    frames: sprite.anims.currentAnim?.frames.map((frame) => frame.textureFrame),
                    total: sprite.anims.getTotalFrames(),
                    paused: sprite.anims.isPaused,
                    allPresent: !!sprite.anims.currentAnim && sprite.anims.currentAnim.frames.every((frame) => sprite.texture.has(frame.textureFrame)),
                }))
        })
    const impactLabels = () =>
        page.evaluate(() => {
            const scene = window.__gri36Game.scene.getScenes(true)[0]
            return scene.children.list.filter((object) => object.type === "Text" && / impacto$/.test(object.text)).length
        })

    for (const view of [...measuredPilots.map((pilot) => pilot.name), "pilotos"]) {
        log("preview", view)
        await page.goto(new globalThis.URL(`/preview/creature-${view}`, URL).href, { waitUntil: "domcontentloaded" })
        await activeScene()
        await sleep(1200)
        const shots = []
        const captureZooms = CHECK_LAHERCE ? ["1x (escala real)"] : ["1x (escala real)", "2x", "4x"]
        for (const zoom of captureZooms) {
            log("preview", view, zoom)
            await page.getByRole("button", { name: zoom, exact: true }).click()
            await activeScene()
            await sleep(1000)
            const file = `preview-${view}-${zoom.split(" ")[0]}.png`
            await page.locator("canvas").first().screenshot({ path: join(OUT, file), timeout: 120000 })
            shots.push(file)
        }
        await page.getByRole("button", { name: "2x", exact: true }).click()
        await activeScene()
        await sleep(600)
        const all = await sprites()
        const legacy = all.filter((sprite) => sprite.texture.includes("preview-compare-legacy-"))
        const atlas = all.filter((sprite) => sprite.texture.includes("preview-compare-atlas-"))
        for (const sprite of all) if (!sprite.allPresent) problems.push(`preview ${view}: ${sprite.key} has missing frames`)

        log("preview", view, "stepping")
        await page.getByRole("button", { name: "Pausar" }).click()
        const stepped = []
        const stepCount = CHECK_LAHERCE ? 2 : 6
        for (let step = 0; step < stepCount; step++) {
            stepped.push((await sprites()).filter((sprite) => sprite.key?.endsWith("-attacking1-down")).map((sprite) => `${sprite.frame}/${sprite.total}`))
            if (step === 3 && !CHECK_LAHERCE) {
                await page.locator("canvas").first().screenshot({ path: join(OUT, `preview-${view}-stepped.png`), timeout: 120000 })
                shots.push(`preview-${view}-stepped.png`)
            }
            await page.getByRole("button", { name: "Próximo quadro" }).click()
            await sleep(120)
        }
        if (new Set(stepped.map((frames) => frames.join())).size < 2) problems.push(`preview ${view}: stepping did not advance the paused animations`)

        await page.getByRole("button", { name: "Alinhar no início" }).click()
        await sleep(150)
        const aligned = await sprites()
        if (aligned.some((sprite) => sprite.frame !== 1 || !sprite.paused)) problems.push(`preview ${view}: not every sprite realigned (paused) on frame 1`)
        await page.getByRole("button", { name: "Ir ao impacto" }).click()
        await sleep(150)
        const atImpact = await sprites()
        const attackSprites = atImpact.filter((sprite) => /-attacking[12]-/.test(sprite.key ?? "")).length
        const onImpact = await impactLabels()
        if (onImpact !== attackSprites) problems.push(`preview ${view}: ${onImpact} of ${attackSprites} attack sprites on their impact frame`)
        const attacks = view === "pilotos" ? undefined : await legacyAttackRows(page, view)
        if (attacks) checkLegacyAttackRows(view, attacks, atImpact)
        await page.locator("canvas").first().screenshot({ path: join(OUT, `preview-${view}-impact.png`), timeout: 120000 })
        shots.push(`preview-${view}-impact.png`)

        if (view === "pilotos") {
            // The collective route lists every rig atlas of the manifest (more than these pilots as
            // creatures migrate): each one must show the five actions in the four directions.
            const byCreature = new Map()
            for (const sprite of atlas) {
                const match = /^preview-compare-atlas-(.+)-(idle|walking|attacking1|attacking2|casting)-(up|left|down|right)$/.exec(sprite.key ?? "")
                if (!match || sprite.texture !== `preview-compare-atlas-${match[1]}`) {
                    problems.push(`preview pilotos: unexpected atlas animation ${sprite.key} on ${sprite.texture}`)
                    continue
                }
                const cells = byCreature.get(match[1]) ?? new Set()
                cells.add(`${match[2]}-${match[3]}`)
                byCreature.set(match[1], cells)
            }
            // Expected list from the served manifest (the same module the preview route reads), not
            // from the sprites: a creature in the manifest that the route fails to draw is reported.
            const expected = await page.evaluate(async () => {
                const { findPreviewAsset } = await import("/src/preview/previewAssets.ts")
                return (findPreviewAsset("creature", "pilotos")?.pilots ?? []).map((pilot) => pilot.name).sort()
            })
            for (const name of REQUIRED_ATLASES) if (!expected.includes(name)) problems.push(`preview pilotos: ${name} is not in the served manifest`)
            for (const name of expected) {
                const cells = byCreature.get(name)?.size ?? 0
                if (cells !== 20) problems.push(`preview pilotos: ${name} shows ${cells} of 20 action/direction cells`)
            }
            for (const name of byCreature.keys()) if (!expected.includes(name)) problems.push(`preview pilotos: ${name} is drawn but not in the served manifest`)
            if (atlas.length !== expected.length * 20 || legacy.length !== 0) problems.push(`preview pilotos: expected 0 legacy + ${expected.length * 20} atlas animations, got ${legacy.length} + ${atlas.length}`)
            result.pilotosExpected = expected
            result.pilotosCreatures = [...byCreature.keys()].sort()
        } else {
            const expectedLegacy = RIG_ATLASES.find(({ name }) => name === view)?.legacy.layout === "lpc" ? 16 : 20
            if (atlas.length !== 20 || legacy.length !== expectedLegacy) problems.push(`preview ${view}: expected ${expectedLegacy} legacy + 20 atlas animations, got ${legacy.length} + ${atlas.length}`)
        }
        result[view] = { shots, animations: { legacy: legacy.length, atlas: atlas.length }, stepped, attackSpritesOnImpact: `${onImpact}/${attackSprites}`, ...(attacks ? { legacyAttacks: attacks } : {}) }
    }
    await page.close()
    return result
}

/** `meta.legacy.attacks` of a creature's committed rig atlas, read over HTTP like the preview manifest. */
async function legacyAttackRows(page, name) {
    const pilot = RIG_ATLASES.find((entry) => entry.name === name)
    if (!pilot) return undefined
    return page.evaluate(async (json) => (await (await fetch(`/assets/${json}`)).json()).meta?.legacy?.attacks, pilot.atlas.json)
}

/**
 * The legacy attack cells must play the declared rows (both attacks, four directions) and stop on its
 * impact frame. The default LPC rows also exist in the sheet and carry impact labels, so only the
 * frame indices tell them apart.
 */
function checkLegacyAttackRows(view, attacks, atImpact) {
    const directions = ["up", "left", "down", "right"]
    for (const action of ["attacking1", "attacking2"]) {
        const row = attacks[action]
        directions.forEach((direction, column) => {
            const sprite = atImpact.find((entry) => entry.texture.includes("preview-compare-legacy-") && entry.key?.endsWith(`-${action}-${direction}`))
            const start = row.startingFrame + column * LPC_FRAMES_PER_ROW
            const expected = Array.from({ length: row.usedFramesPerRow }, (_, index) => start + index)
            if (!sprite) problems.push(`preview ${view}: legacy ${action} ${direction} not drawn`)
            else if (JSON.stringify(sprite.frames) !== JSON.stringify(expected)) problems.push(`preview ${view}: legacy ${action} ${direction} plays frames ${sprite.frames?.join(",")}, expected ${start}..${start + row.usedFramesPerRow - 1}`)
            else if (sprite.frame !== row.impactFrame || sprite.textureFrame !== start + row.impactFrame - 1) problems.push(`preview ${view}: legacy ${action} ${direction} at impact shows ${sprite.frame}/${sprite.total} (frame ${sprite.textureFrame}), expected ${row.impactFrame}/${row.usedFramesPerRow}`)
        })
    }
}

// ---------------------------------------------------------------------------------------------
// 2. Load time and texture page per visual
// ---------------------------------------------------------------------------------------------
/**
 * Each sample runs the game's own visual definition (`migratedCreatureVisual`, atlas or legacy):
 * its `preload` issues every loader call the game makes (the atlas also loads its JSON a second
 * time as animation data). Keys get a probe prefix and URLs a cache-busting query, so every run
 * downloads again and never touches the game's textures. A sample ends on the loader `complete`
 * (every file of the definition loaded and processed) and only counts when the creature could
 * animate: the texture is there and, for an atlas, its animation data is in the JSON cache.
 */
async function loadChecks() {
    log("load")
    const page = await openPage()
    await startNewRun(page)
    const result = await page.evaluate(
        async ({ pilots, runs }) => {
            const { migratedCreatureVisual } = await import("/src/game/creature/visual/migratedCreatureVisual.ts")
            const game = window.__gri36Game
            const loadOnce = (pilot, kind, run) =>
                new Promise((resolve) => {
                    const probe = `gri36-probe-${pilot.name}-${kind}-${run}`
                    const scene = game.scene.add(probe, {}, true)
                    // Same loader path as the Preloader: the definitions use paths relative to /assets.
                    scene.load.setPath("assets")
                    const bust = `gri36probe=${run}-${Date.now()}`
                    const probeKey = (key) => `${probe}:${key}`
                    const busted = (value) => (typeof value === "string" && value.includes("spritesheets/") ? `${value}${value.includes("?") ? "&" : "?"}${bust}` : value)
                    const calls = []
                    const load = new Proxy(scene.load, {
                        get(target, property) {
                            const value = Reflect.get(target, property)
                            if (typeof value !== "function") return value
                            return (key, ...rest) => {
                                calls.push(String(property))
                                return value.call(target, probeKey(key), ...rest.map(busted))
                            }
                        },
                    })
                    const visual = migratedCreatureVisual(pilot.name, kind === "legacy" ? new Set([pilot.name]) : new Set())
                    scene.load.once("complete", () => {
                        const elapsed = performance.now() - started
                        const texture = game.textures.exists(probeKey(visual.textureKey)) ? game.textures.get(probeKey(visual.textureKey)) : null
                        const source = texture?.source?.[0]
                        const animationData = kind === "atlas" ? scene.cache.json.get(probeKey(`${visual.textureKey}-atlas-data`)) : null
                        const ready = Boolean(source) && (kind !== "atlas" || Boolean(animationData?.animations && Object.keys(animationData.animations).length))
                        game.scene.stop(probe)
                        resolve({ ms: elapsed, page: source ? { width: source.width, height: source.height } : null, ready, calls })
                    })
                    visual.preload({ load })
                    const started = performance.now()
                    scene.load.start()
                })
            const rows = []
            for (const pilot of pilots) {
                for (const kind of ["legacy", "atlas"]) {
                    const samples = []
                    let last = null
                    let notReady = 0
                    for (let run = 0; run < runs; run++) {
                        last = await loadOnce(pilot, kind, run)
                        if (last.ready) samples.push(last.ms)
                        else notReady += 1
                    }
                    rows.push({ creature: pilot.name, visual: kind, layout: kind === "legacy" ? pilot.legacy.layout : "atlas", loaderCalls: last.calls, samples, notReady, page: last.page })
                }
            }
            return rows
        },
        { pilots: measuredPilots, runs: LOAD_RUNS }
    )
    await page.close()
    for (const row of result) {
        if (row.notReady > 0 || row.samples.length !== LOAD_RUNS) problems.push(`load ${row.creature} ${row.visual}: ${row.notReady} of ${LOAD_RUNS} loads ended without the data to animate`)
        if (row.visual === "atlas" && !(row.loaderCalls.includes("atlas") && row.loaderCalls.includes("json"))) problems.push(`load ${row.creature} atlas: the game definition did not load the atlas and its animation data (${row.loaderCalls})`)
    }
    return result.map((row) => ({
        ...row,
        samples: row.samples.map((value) => round(value, 1)),
        medianMs: round(median(row.samples), 1),
        rgbaBytes: row.page ? row.page.width * row.page.height * 4 : null,
    }))
}

// ---------------------------------------------------------------------------------------------
// 3. Battle with pilots and legacy creatures (atlas)
// ---------------------------------------------------------------------------------------------
/** Installs in the page a helper that builds a fixed roster from the game registries. */
async function installRoster(page) {
    await page.evaluate(async () => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        window.__gri36Roster = (players, enemies) => {
            const scene = window.__gri36Game.scene.getScene("Game")
            for (const creature of [...scene.playerTeam.getChildren()]) {
                scene.playerTeam.remove(creature, true, true)
            }
            for (const creature of [...scene.enemyTeam.getChildren()]) scene.enemyTeam.remove(creature, true, true)
            const width = scene.scale.width
            const height = scene.scale.height
            const copies = {}
            players.forEach((name, index) => {
                const character = CharacterRegistry.create(name, scene, `gri36-${name}-${index}`)
                // At most two copies per level: three equal units would merge into a higher level.
                copies[name] = (copies[name] ?? 0) + 1
                character.levelUpTo(Math.ceil(copies[name] / 2))
                scene.playerTeam.add(character)
                character.refreshStats()
                character.body.reset(width * (0.2 + 0.6 * ((index % 6) / 5)), height * (0.72 + 0.08 * Math.floor(index / 6)))
            })
            enemies.forEach((name, index) => {
                const monster = MonsterRegistry.create(name, scene)
                scene.enemyTeam.add(monster)
                monster.refreshStats()
                monster.body.reset(width * (0.2 + 0.6 * ((index % 6) / 5)), height * (0.25 - 0.08 * Math.floor(index / 6)))
            })
            return { players: scene.playerTeam.getChildren().length, enemies: scene.enemyTeam.getChildren().length }
        }
    })
}

const describeUnits = () => {
    const game = window.__gri36Game
    const scene = game.scene.getScene("Game")
    return [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()].map((creature) => ({
        name: creature.name,
        texture: creature.texture.key,
        frame: creature.frame.name,
        size: `${creature.width}x${creature.height}`,
        origin: `${creature.originX},${creature.originY}`,
        body: creature.body ? `${creature.body.width}x${creature.body.height}@${creature.body.offset.x},${creature.body.offset.y}` : null,
    }))
}

/** Starts the round like the player (Space on the canvas); falls back to the same scene request. */
async function startFight(page) {
    await page.mouse.click(5, 995)
    await page.keyboard.press("Space")
    const started = await page
        .waitForFunction(() => window.__gri36Game.scene.getScene("Game").state === "fighting", null, { timeout: 5000 })
        .then(() => true)
        .catch(() => false)
    if (!started) await page.evaluate(() => window.__gri36Game.scene.getScene("Game").requestStartRound())
    await page.waitForFunction(() => window.__gri36Game.scene.getScene("Game").state === "fighting", null, { timeout: 60000 })
}

async function battleChecks() {
    log("battle")
    const page = await openPage()
    await startNewRun(page)
    await installRoster(page)
    const players = CHECK_LAHERCE ? ["laherce", "laherce", "dranho", "iago", "fandral"] : ["dranho", "iago", "iago", "arthas", "fandral"]
    const enemies = ["zombie", "zombie", "zombie", "skeleton", "skeleton", "slime"]
    await page.evaluate(({ players, enemies }) => window.__gri36Roster(players, enemies), { players, enemies })
    await sleep(500)
    log("battle", "units")
    const units = await page.evaluate(describeUnits)

    const resources = await page.evaluate((names) => {
        const game = window.__gri36Game
        return Object.fromEntries(
            names.map((name) => {
                const texture = game.textures.get(name)
                const source = texture?.source?.[0]
                return [name, { textures: game.textures.getTextureKeys().filter((key) => key === name || key.startsWith(`${name}-`)).length, page: source ? `${source.width}x${source.height}` : null, animations: game.anims.anims.keys().filter((key) => key.startsWith(`${name}-`)).length }]
            })
        )
    }, PILOTS.map((pilot) => pilot.name))

    // More copies of every pilot must not add textures or animation definitions.
    log("battle", "repeats")
    await page.evaluate(({ players, enemies }) => window.__gri36Roster([...players, players[0], "iago", "dranho"], [...enemies, "zombie", "zombie"]), { players, enemies })
    const resourcesAfterRepeats = await page.evaluate((names) => {
        const game = window.__gri36Game
        return Object.fromEntries(names.map((name) => [name, { textures: game.textures.getTextureKeys().filter((key) => key === name || key.startsWith(`${name}-`)).length, animations: game.anims.anims.keys().filter((key) => key.startsWith(`${name}-`)).length }]))
    }, PILOTS.map((pilot) => pilot.name))
    for (const pilot of PILOTS) {
        if (resources[pilot.name].textures !== 1) problems.push(`battle: ${pilot.name} uses ${resources[pilot.name].textures} textures`)
        if (resources[pilot.name].animations !== 20) problems.push(`battle: ${pilot.name} has ${resources[pilot.name].animations} animation definitions (expected 5 actions x 4 directions)`)
        if (JSON.stringify(resourcesAfterRepeats[pilot.name]) !== JSON.stringify({ textures: resources[pilot.name].textures, animations: resources[pilot.name].animations })) problems.push(`battle: repeating ${pilot.name} added resources`)
    }
    await page.evaluate(({ players, enemies }) => window.__gri36Roster(players, enemies), { players, enemies })

    // Controlled attacks: both variants of Iago and the zombie through the game's own attack path.
    log("battle", "attacks")
    const attacks = await page.evaluate(() => {
        const game = window.__gri36Game
        const scene = game.scene.getScene("Game")
        const iago = scene.playerTeam.getChildren().find((creature) => creature.name === "iago")
        const zombie = scene.enemyTeam.getChildren().find((creature) => creature.name === "zombie")
        const laherce = scene.playerTeam.getChildren().find((creature) => creature.name === "laherce")
        const results = []
        game.loop.sleep()
        let time = performance.now()
        try {
            const pairs = laherce ? [[laherce, zombie]] : [[iago, zombie], [zombie, iago]]
            for (const [attacker, target] of pairs) {
                const original = { getAttackingAnimation: attacker.getAttackingAnimation, landAttack: attacker.landAttack, target: attacker.target }
                for (const variant of ["attacking1", "attacking2"]) {
                    let elapsed = 0
                    let landed = null
                    let lands = 0
                    attacker.getAttackingAnimation = () => variant
                    attacker.landAttack = function () {
                        lands += 1
                        landed ??= { ms: Math.round(elapsed), frame: this.anims.currentFrame?.index, frames: this.anims.getTotalFrames(), key: this.anims.currentAnim?.key }
                    }
                    attacker.target = target
                    attacker.attacking = false
                    attacker.startAttack()
                    const started = attacker.attacking
                    while (attacker.attacking && elapsed < 10000) {
                        time += 1000 / 60
                        elapsed += 1000 / 60
                        game.headlessStep(time, 1000 / 60)
                    }
                    results.push({
                        creature: attacker.name,
                        variant,
                        started,
                        configuredImpact: attacker.getAttackAnimationImpactFrame(variant),
                        landed,
                        lands,
                        durationMs: Math.round(elapsed),
                        expectedMs: Math.round(1000 / attacker.getAttackingSpeed()),
                    })
                }
                Object.assign(attacker, original)
                attacker.attacking = false
                attacker.idle?.()
            }
        } finally {
            game.loop.wake()
        }
        return results
    })
    for (const attack of attacks) {
        if (!attack.started || attack.lands !== 1) problems.push(`attack ${attack.creature} ${attack.variant}: impact callback did not fire exactly once`)
        else if (attack.landed.frame !== attack.configuredImpact) problems.push(`attack ${attack.creature} ${attack.variant}: landed on frame ${attack.landed.frame}, configured ${attack.configuredImpact}`)
        if (Math.abs(attack.durationMs - attack.expectedMs) > 2 * (1000 / 60)) problems.push(`attack ${attack.creature} ${attack.variant}: lasted ${attack.durationMs} ms, expected ${attack.expectedMs}`)
    }

    log("battle", "fight")
    if (CHECK_LAHERCE) await page.evaluate(watchVolleys)
    await startFight(page)

    if (CHECK_LAHERCE) {
        await page.waitForFunction(() => {
            const game = window.__gri36Game
            const scene = game.scene.getScene("Game")
            if (scene.state !== "fighting" || !scene.playerTeam.getChildren().some(({ name, attacking }) => name === "laherce" && attacking)) return false
            game.loop.sleep()
            return true
        })
        await page.locator("canvas").first().screenshot({ path: join(OUT, "battle-pilots.png"), timeout: 120000 })
    }

    // The fight itself, stepped deterministically.
    const combat = await page.evaluate(() => {
        const game = window.__gri36Game
        const scene = game.scene.getScene("Game")
        const played = {}
        const bodies = {}
        const depthChecks = {}
        game.loop.sleep()
        let time = performance.now()
        let steps = 0
        try {
            while (steps < 60 * 25 && scene.state === "fighting") {
                time += 1000 / 60
                steps += 1
                // Grid row of each creature when the step starts: `updateDepth` runs during the step,
                // so a creature crossing a row boundary in that step may still carry the row it left.
                const rowsBefore = new Map()
                if (steps % 30 === 0) {
                    for (const creature of [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()]) rowsBefore.set(creature, scene.grid.worldToCell(creature.x, creature.y)?.row)
                }
                game.headlessStep(time, 1000 / 60)
                for (const creature of [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()]) {
                    if (!creature.active) continue
                    const key = creature.anims.currentAnim?.key
                    if (key) played[key] = (played[key] ?? 0) + 1
                    ;(bodies[creature.name] ??= new Set()).add(`${creature.body.width}x${creature.body.height}@${creature.body.offset.x},${creature.body.offset.y}`)
                    if (steps % 30 === 0) {
                        // Every creature, pilot or legacy, is drawn at the depth of its grid row.
                        // `Creature.updateDepth` keeps the last depth on row 0 or off the grid: those
                        // points are counted apart, not checked.
                        const check = (depthChecks[creature.name] ??= { samples: 0, gridRow: 0, notUpdatedByGame: 0, mismatches: [] })
                        const row = scene.grid.worldToCell(creature.x, creature.y)?.row
                        const rowBefore = rowsBefore.get(creature)
                        if (!row) check.notUpdatedByGame += 1
                        else {
                            check.samples += 1
                            // The row at the end of the step, or the one it started on while crossing.
                            if (creature.depth === row || (rowBefore && rowBefore !== row && creature.depth === rowBefore)) check.gridRow += 1
                            else check.mismatches.push({ step: steps, row, rowBefore, depth: creature.depth, y: Math.round(creature.y) })
                        }
                    }
                }
            }
        } finally {
            game.loop.wake()
        }
        return {
            steps,
            gameSeconds: Math.round((steps / 60) * 10) / 10,
            state: scene.state,
            played,
            bodies: Object.fromEntries(Object.entries(bodies).map(([name, set]) => [name, [...set]])),
            depthChecks,
        }
    })
    if (!CHECK_LAHERCE) {
        await sleep(600)
        await page.locator("canvas").first().screenshot({ path: join(OUT, "battle-pilots.png"), timeout: 120000 })
    }
    const volley = CHECK_LAHERCE ? await readVolleys(page, "atlas") : undefined
    for (const pilot of PILOTS) {
        if (!Object.keys(combat.played).some((key) => key.startsWith(`${pilot.name}-`))) problems.push(`battle: ${pilot.name} played no animation`)
        // The Arcade body keeps the geometry of the legacy creatures: the full 64x64 frame, no offset.
        if (JSON.stringify(combat.bodies[pilot.name] ?? []) !== JSON.stringify([EXPECTED_BODY])) problems.push(`battle: ${pilot.name} body ${JSON.stringify(combat.bodies[pilot.name])}, expected only ${EXPECTED_BODY}`)
        // Every sampled point: drawn at the depth of its grid row, like the legacy creatures.
        const depth = combat.depthChecks[pilot.name]
        if (!depth || depth.samples === 0) problems.push(`battle: ${pilot.name} has no depth sample`)
        else if (depth.gridRow !== depth.samples) problems.push(`battle: ${pilot.name} drawn off its grid row depth in ${depth.samples - depth.gridRow} of ${depth.samples} samples`)
    }
    for (const unit of units) {
        if (unit.size !== "64x64" || unit.origin !== "0.5,0.75") problems.push(`battle: ${unit.name} sprite ${unit.size} origin ${unit.origin}`)
        if (PILOTS.some((pilot) => pilot.name === unit.name) && unit.body !== EXPECTED_BODY) problems.push(`battle: ${unit.name} created with body ${unit.body}, expected ${EXPECTED_BODY}`)
        if (PILOTS.some((pilot) => pilot.name === unit.name) && unit.frame !== "idle_down_0") problems.push(`battle: ${unit.name} created with frame ${unit.frame}`)
    }
    await page.close()
    const legacyVolley = CHECK_LAHERCE ? await legacyVolleyChecks() : undefined
    return { units, resources, resourcesAfterRepeats, attacks, volley, legacyVolley, combat }
}

/**
 * Records every Volley the game itself starts during the fight (no direct call): the moment the
 * mana bar fills runs `startCastingAbility`, which must create the whole Volley right then, at the
 * archer's position, once per full bar. Arrows are recorded as the projectile group receives them.
 */
function watchVolleys() {
    const game = window.__gri36Game
    const scene = game.scene.getScene("Game")
    const record = (window.__gri49Volleys = { casts: [], castAbilityCalls: 0 })
    let current
    const add = scene.projectiles.add
    scene.projectiles.add = function (child, ...rest) {
        current?.arrows.push({ x: child.x, y: child.y, texture: child.texture.key })
        return add.call(this, child, ...rest)
    }
    for (const archer of scene.playerTeam.getChildren().filter(({ name }) => name === "laherce")) {
        const cast = archer.castAbility
        archer.castAbility = function (...args) {
            record.castAbilityCalls += 1
            return cast.apply(this, args)
        }
        const start = archer.startCastingAbility
        archer.startCastingAbility = function (...args) {
            const entry = { archer: this.id, time: Math.round(scene.time.now), state: scene.state, mana: this.mana, maxMana: this.maxMana, at: { x: this.x, y: this.y }, arrows: [] }
            current = entry
            try {
                return start.apply(this, args)
            } finally {
                current = undefined
                entry.manaAfter = this.mana
                record.casts.push(entry)
            }
        }
    }
}

async function readVolleys(page, visual) {
    const result = await page.evaluate(async () => {
        const { LAHERCE_VOLLEY_ARROWS } = await import("/src/game/creature/classes/LaherceVolley.ts")
        const scene = window.__gri36Game.scene.getScene("Game")
        const texture = window.__gri36Game.textures.get("laherce")?.source?.[0]
        return { expected: LAHERCE_VOLLEY_ARROWS, page: texture ? `${texture.width}x${texture.height}` : null, state: scene.state, ...window.__gri49Volleys }
    })
    const label = `Volley (${visual})`
    if (result.casts.length === 0) problems.push(`${label}: the fight ended without a Volley`)
    if (result.castAbilityCalls !== result.casts.length) problems.push(`${label}: ${result.castAbilityCalls} casts for ${result.casts.length} full mana bars`)
    for (const cast of result.casts) {
        if (cast.state !== "fighting" || cast.mana !== cast.maxMana || cast.manaAfter !== 0) problems.push(`${label}: cast outside a full bar in fighting ${JSON.stringify(cast)}`)
        if (cast.arrows.length !== result.expected) problems.push(`${label}: ${cast.arrows.length} arrows created when the bar filled, expected ${result.expected}`)
        if (!cast.arrows.every(({ x, y, texture }) => x === cast.at.x && y === cast.at.y && texture === "arrow")) problems.push(`${label}: arrows away from the archer ${JSON.stringify(cast)}`)
    }
    return { ...result, casts: result.casts.map(({ arrows, ...cast }) => ({ ...cast, arrows: arrows.length })) }
}

/** The same Volley observation on the legacy LPC sheet, chosen like the debug menu does (saved choice, then load). */
async function legacyVolleyChecks() {
    log("battle", "legacy volley")
    const page = await openPage()
    await page.goto(URL)
    await page.evaluate(([key]) => localStorage.setItem(key, JSON.stringify(["laherce"])), [LEGACY_KEY])
    await startNewRun(page)
    await installRoster(page)
    await page.evaluate(() => window.__gri36Roster(["laherce", "laherce", "dranho", "iago", "fandral"], ["zombie", "zombie", "zombie", "skeleton", "skeleton", "slime"]))
    await sleep(500)
    await page.evaluate(watchVolleys)
    await startFight(page)
    await page.evaluate(() => {
        const game = window.__gri36Game
        const scene = game.scene.getScene("Game")
        game.loop.sleep()
        let time = performance.now()
        try {
            for (let steps = 0; steps < 60 * 25 && scene.state === "fighting"; steps++) {
                time += 1000 / 60
                game.headlessStep(time, 1000 / 60)
            }
        } finally {
            game.loop.wake()
        }
    })
    const result = await readVolleys(page, "legacy")
    if (result.page !== "832x3968") problems.push(`Volley (legacy): laherce texture ${result.page}, expected the LPC sheet`)
    await page.evaluate(([key]) => localStorage.removeItem(key), [LEGACY_KEY])
    await page.close()
    return result
}

// ---------------------------------------------------------------------------------------------
// 4. Battle cost (atlas vs legacy, per pilot) and 5. reversal through the debug menu
// ---------------------------------------------------------------------------------------------
/** Switches the pilots in the debug menu (it saves the run and reloads), then continues the run. */
async function switchVisuals(page, legacyNames) {
    await page.getByRole("button", { name: "Open debug menu" }).click()
    for (const pilot of PILOTS) {
        const label = `${pilot.name} (${pilot.legacy.layout.toUpperCase()})`
        const toggle = page.getByLabel(label, { exact: true })
        if ((await toggle.isChecked()) !== legacyNames.includes(pilot.name)) await toggle.click()
    }
    await Promise.all([page.waitForEvent("load", { timeout: 120000 }), page.getByRole("button", { name: "aplicar e recarregar" }).click()])
    await page.getByRole("button", { name: "Continuar" }).click({ timeout: 180000 })
    await waitGame(page)
}

const readRun = (names) => {
    const game = window.__gri36Game
    const scene = game.scene.getScene("Game")
    const keys = ["progress", "characters", "bench", "store", "runjournal"]
    const stored = Object.fromEntries(keys.map((key) => [key, localStorage.getItem(key)]))
    const progress = JSON.parse(stored.progress ?? "{}")
    return {
        stored,
        hydrated: {
            floor: scene.floor,
            gold: scene.playerGold,
            lives: scene.playerLives,
            team: scene.playerTeam.getChildren().map((creature) => `${creature.name}#${creature.id}@${creature.level}`).sort(),
            items: progress.availableItems,
        },
        textures: Object.fromEntries(names.map((name) => {
            const source = game.textures.get(name)?.source?.[0]
            return [name, source ? `${source.width}x${source.height}` : null]
        })),
        legacyChoice: localStorage.getItem("legacy-creature-visuals"),
    }
}

/** Frame cost of a fixed fight: only consecutive frames in `fighting` with the whole roster alive. */
async function measureCost(page, pilot, label) {
    await installRoster(page)
    const players = pilot.kind === "character" ? Array.from({ length: COPIES }, () => pilot.name) : ["arthas", "arthas", "fandral"]
    const enemies = pilot.kind === "monster" ? Array.from({ length: COPIES }, () => pilot.name) : ["skeleton", "skeleton", "skeleton"]
    await page.evaluate(({ players, enemies }) => window.__gri36Roster(players, enemies), { players, enemies })
    await sleep(300)
    await startFight(page)
    const sample = await page.evaluate(async (seconds) => {
        const game = window.__gri36Game
        const scene = game.scene.getScene("Game")
        const roster = [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()]
        // Nobody dies while measuring: the roster stays the reference composition.
        for (const creature of roster) creature.takeDamage = () => 0
        const isReference = () => scene.state === "fighting" && roster.every((creature) => creature.active)
        const frames = []
        let stepStart = 0
        const onPreStep = () => (stepStart = performance.now())
        const onPostRender = () => frames.push({ at: performance.now(), cost: performance.now() - stepStart, reference: isReference() })
        game.events.on("prestep", onPreStep)
        game.events.on("postrender", onPostRender)
        await new Promise((resolve) => setTimeout(resolve, seconds * 1000))
        game.events.off("prestep", onPreStep)
        game.events.off("postrender", onPostRender)
        // Consecutive reference frames form a segment; a frame outside the reference ends it.
        const segments = []
        let current = null
        for (const frame of frames) {
            if (frame.reference) {
                current ??= []
                current.push(frame)
            } else if (current) {
                segments.push(current)
                current = null
            }
        }
        if (current) segments.push(current)
        // The metrics come from one contiguous segment (the longest), never from frames of different segments.
        const longest = segments.reduce((best, segment) => (segment.length > best.length ? segment : best), [])
        scene.resetFloor?.()
        return {
            totalFrames: frames.length,
            referenceFrames: segments.reduce((total, segment) => total + segment.length, 0),
            segments: segments.length,
            measuredFrames: longest.length,
            costs: longest.map((frame) => frame.cost),
            intervals: longest.slice(1).map((frame, index) => frame.at - longest[index].at),
        }
    }, COST_SECONDS)
    await page.waitForFunction(() => window.__gri36Game.scene.getScene("Game").state === "idle", null, { timeout: 60000 }).catch(() => undefined)
    if (sample.measuredFrames < MIN_COST_FRAMES) {
        problems.push(`cost ${pilot.name} (${label}): the longest contiguous reference segment has ${sample.measuredFrames} frames, at least ${MIN_COST_FRAMES} needed (${sample.segments} segments, ${sample.totalFrames} frames)`)
    }
    return {
        condition: `state === "fighting" and the whole roster (${players.join(", ")} vs ${enemies.join(", ")}) alive; metrics over the longest contiguous segment`,
        totalFrames: sample.totalFrames,
        referenceFrames: sample.referenceFrames,
        segments: sample.segments,
        discardedSegments: Math.max(0, sample.segments - 1),
        measuredFrames: sample.measuredFrames,
        stepMedianMs: round(median(sample.costs)),
        stepP95Ms: round(percentile(sample.costs, 0.95)),
        frameIntervalMedianMs: round(median(sample.intervals)),
        frameIntervalP95Ms: round(percentile(sample.intervals, 0.95)),
    }
}

async function costAndReversalChecks() {
    log("cost and reversal")
    const page = await openPage()
    await startNewRun(page)
    await installRoster(page)
    const names = PILOTS.map(({ name }) => name)
    const snapshot = () => page.evaluate(readRun, names)
    const prepare = () => page.evaluate((players) => {
        const scene = window.__gri36Game.scene.getScene("Game")
        window.__gri36Roster(players, ["zombie"])
        scene.playerTeam.saveCurrentCharacters()
        scene.saveProgress()
    }, CHECK_LAHERCE ? ["laherce", "iago", "dranho"] : ["iago", "dranho"])
    const history = async (variant, portrait) => {
        if (!CHECK_LAHERCE) return
        await page.evaluate(() => {
            const scene = window.__gri36Game.scene.getScene("Game")
            const comp = scene.playerTeam.getChildren().map(({ name, id, level }) => ({ name, id, level, items: [] }))
            localStorage.setItem("gamerecords", JSON.stringify([{ finishedAt: Date.now(), floor: 12, comp, traits: [] }]))
        })
        await page.getByRole("button", { name: "Open menu" }).click()
        await page.getByRole("button", { name: "Histórico" }).click()
        await page.getByRole("tab", { name: /Runs/ }).click()
        const dialog = page.getByRole("dialog")
        const avatar = dialog.locator(`img[src*="/portraits/${portrait}"]`).first()
        await avatar.waitFor()
        const result = await avatar.evaluate(async (image) => {
            await image.decode()
            const wrapper = image.parentElement
            return { src: image.getAttribute("src"), size: image.getBoundingClientRect().width, radius: getComputedStyle(wrapper).borderRadius }
        })
        if (result.radius !== "50%" || result.size !== 48) problems.push(`history ${variant}: ${JSON.stringify(result)}`)
        await dialog.screenshot({ path: join(OUT, `history-${variant}.png`) })
        await page.getByRole("button", { name: "Fechar histórico" }).click()
        await page.getByRole("button", { name: "Fechar Menu", exact: true }).click()
        return result
    }
    await prepare()
    const start = await snapshot()
    const atlasPortrait = await history("atlas", "laherce-rig.webp")

    const cost = {}
    if (!CHECK_LAHERCE) for (const pilot of PILOTS) cost[pilot.name] = { atlas: await measureCost(page, pilot, "atlas") }

    // Reversal: every pilot back to its legacy visual.
    if (!CHECK_LAHERCE) await prepare()
    const beforeSwitch = await snapshot()
    await switchVisuals(page, measuredPilots.map((pilot) => pilot.name))
    const asLegacy = await snapshot()
    const legacyPortrait = await history("legacy", "laherce.webp")
    await page.locator("canvas").first().screenshot({ path: join(OUT, "reversal-legacy.png"), timeout: 120000 })
    if (!CHECK_LAHERCE) for (const pilot of PILOTS) cost[pilot.name].legacy = await measureCost(page, pilot, "legacy")

    if (!CHECK_LAHERCE) await prepare()
    const beforeBack = await snapshot()
    await switchVisuals(page, [])
    const backToAtlas = await snapshot()
    const restoredPortrait = await history("restored", "laherce-rig.webp")
    await page.locator("canvas").first().screenshot({ path: join(OUT, "reversal-atlas.png"), timeout: 120000 })

    const sameRun = (left, right, label) => {
        for (const key of RUN_KEYS) if (left.stored[key] !== right.stored[key]) problems.push(`reversal ${label}: run key "${key}" changed`)
        if (JSON.stringify(left.hydrated) !== JSON.stringify(right.hydrated)) problems.push(`reversal ${label}: hydrated run differs ${JSON.stringify(left.hydrated)} vs ${JSON.stringify(right.hydrated)}`)
    }
    sameRun(beforeSwitch, asLegacy, "to legacy")
    sameRun(beforeBack, backToAtlas, "back to atlas")
    const legacyTextures = CHECK_LAHERCE ? { ...start.textures, laherce: "832x3968" } : { dranho: "576x1280", iago: "576x1280", zombie: "832x3456" }
    if (JSON.stringify(asLegacy.textures) !== JSON.stringify(legacyTextures)) problems.push(`reversal: legacy textures not loaded ${JSON.stringify(asLegacy.textures)}`)
    if (JSON.stringify(backToAtlas.textures) !== JSON.stringify(start.textures)) problems.push(`reversal: atlas textures not restored ${JSON.stringify(backToAtlas.textures)}`)
    if (backToAtlas.legacyChoice !== null) problems.push("reversal: the legacy choice was not cleared")
    await page.close()
    const summary = (run) => ({ hydrated: run.hydrated, textures: run.textures, legacyChoice: run.legacyChoice })
    return { cost, reversal: { start: summary(start), beforeSwitch: summary(beforeSwitch), asLegacy: summary(asLegacy), beforeBack: summary(beforeBack), backToAtlas: summary(backToAtlas), atlasPortrait, legacyPortrait, restoredPortrait } }
}

try {
    // GF_ONLY=preview,load,battle,cost runs a subset (debugging); the evidence run runs everything.
    const only = process.env.GF_ONLY ? process.env.GF_ONLY.split(",") : undefined
    const runs = (section) => !only || only.includes(section)
    if (runs("preview")) evidence.preview = await previewChecks()
    if (runs("load")) evidence.load = await loadChecks()
    if (runs("battle")) evidence.battle = await battleChecks()
    if (runs("cost")) Object.assign(evidence, await costAndReversalChecks())
} catch (error) {
    problems.push(`script: ${error?.stack ?? error}`)
}

evidence.problems = problems
evidence.ok = problems.length === 0
writeFileSync(join(OUT, "pilots-check.json"), `${JSON.stringify(evidence, null, 2)}\n`)
log("ok", evidence.ok, "problems", problems.length)
if (problems.length) console.log(problems.join("\n"))
await browser.close()
process.exit(evidence.ok ? 0 : 1)
