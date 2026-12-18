// GRI-59 evidence: Banguela migrated to its rig atlas (the first LPC character, whose class plays its
// own LPC rows), in /preview and in real fights, next to the creatures already migrated and to
// creatures that keep their legacy visuals.
//
//   GF_URL=http://127.0.0.1:7156/ GF_OUT=<dir> node banguela-check.mjs
//
// Adapted from docs/evidence/gri-38/skeleton-check.mjs (left untouched: it documents GRI-38). Runs
// against the Vite dev server of this branch and imports the game registries from it (/src/...).
//
// 1. Preview: /preview/creature-banguela (the LPC rows the class plays | atlas) and
//    /preview/creature-pilotos (every rig atlas side by side). Captures, frame stepping, realign
//    and impact, missing-frame check.
// 2. Load: Banguela's legacy sheet and atlas N times in a probe scene of the running game.
// 3. Battle (atlas): Banguela with migrated and legacy creatures. Texture, initial frame, size,
//    origin, body, depth, animations, repeats, both attacks through the game's own attack path
//    (impact frame, duration, the Fireball leaving Banguela's position) and Flaming Orbs (orbs
//    around him, fireballs launched later from the orbs, no new texture or animation).
// 4. Battle cost: 6 Banguelas with the atlas and with the legacy sheet (debug menu switch).
// 5. Reversal: the debug menu switches Banguela to his legacy sheet and back; the saved run and
//    the hydrated run must not change, and the other migrated creatures keep their atlas.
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
mkdirSync(OUT, { recursive: true })

/** Every creature that plays a rig atlas after GRI-59 (the pilots view and the shared-resource checks use them all). */
const MIGRATED = [
    { name: "dranho", kind: "character", legacy: { path: "spritesheets/characters/dranho.svg", layout: "svg" } },
    { name: "iago", kind: "character", legacy: { path: "spritesheets/characters/iago.svg", layout: "svg" } },
    { name: "zombie", kind: "monster", legacy: { path: "spritesheets/monsters/zombie.png", layout: "lpc" } },
    { name: "skeleton", kind: "monster", legacy: { path: "spritesheets/monsters/skeleton.png", layout: "lpc" } },
    { name: "banguela", kind: "character", legacy: { path: "spritesheets/characters/banguela.png", layout: "lpc" } },
]
/** The creature this change migrates. */
const BANGUELA = MIGRATED.find((creature) => creature.name === "banguela")
const PILOTS = [BANGUELA]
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
    // The first request of a cold dev server waits for Vite to optimize the dependencies.
    page.setDefaultNavigationTimeout(180000)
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
        Object.defineProperty(window, "__gri59Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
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
    await page.waitForFunction(() => window.__gri59Game?.scene?.getScene("Game")?.sys?.isActive(), null, { timeout: 60000 })
    await sleep(1500)
}

// ---------------------------------------------------------------------------------------------
// 1. Preview
// ---------------------------------------------------------------------------------------------
async function previewChecks() {
    const page = await openPage(previewContext)
    const result = {}
    const activeScene = () => page.waitForFunction(() => window.__gri59Game?.scene?.getScenes(true)?.[0]?.sys?.isActive(), null, { timeout: 120000 })
    const sprites = () =>
        page.evaluate(() => {
            const scene = window.__gri59Game.scene.getScenes(true)[0]
            return scene.children.list
                .filter((object) => object.type === "Sprite")
                .map((sprite) => ({
                    texture: sprite.texture.key,
                    key: sprite.anims.currentAnim?.key,
                    frame: sprite.anims.currentFrame?.index,
                    total: sprite.anims.getTotalFrames(),
                    paused: sprite.anims.isPaused,
                    allPresent: !!sprite.anims.currentAnim && sprite.anims.currentAnim.frames.every((frame) => sprite.texture.has(frame.textureFrame)),
                }))
        })
    const impactLabels = () =>
        page.evaluate(() => {
            const scene = window.__gri59Game.scene.getScenes(true)[0]
            return scene.children.list.filter((object) => object.type === "Text" && / impacto$/.test(object.text)).length
        })

    for (const view of [...PILOTS.map((pilot) => pilot.name), "pilotos"]) {
        log("preview", view)
        await page.goto(new globalThis.URL(`/preview/creature-${view}`, URL).href)
        await activeScene()
        await sleep(1200)
        const shots = []
        // The pilots view holds every rig atlas of the game: at 4x its canvas screenshot exhausts the
        // container memory, so it is captured at 1x and 2x only.
        const zooms = view === "pilotos" ? ["1x (escala real)", "2x"] : ["1x (escala real)", "2x", "4x"]
        for (const zoom of zooms) {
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
        for (let step = 0; step < 6; step++) {
            stepped.push((await sprites()).filter((sprite) => sprite.key?.endsWith("-attacking1-down")).map((sprite) => `${sprite.frame}/${sprite.total}`))
            if (step === 3) {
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
        const attackSprites = (await sprites()).filter((sprite) => /-attacking[12]-/.test(sprite.key ?? "")).length
        const onImpact = await impactLabels()
        if (onImpact !== attackSprites) problems.push(`preview ${view}: ${onImpact} of ${attackSprites} attack sprites on their impact frame`)
        await page.locator("canvas").first().screenshot({ path: join(OUT, `preview-${view}-impact.png`), timeout: 120000 })
        shots.push(`preview-${view}-impact.png`)

        // The pilots view holds every creature of the migration list (5 actions x 4 directions each).
        const migrations = await page.evaluate(async () => (await import("/src/game/creature/visual/CreatureVisualMigration.ts")).RIG_ATLAS_MIGRATIONS.length)
        const expectedAtlas = view === "pilotos" ? migrations * 20 : 20
        // The class plays the spellcaster rows (`meta.legacy.attacks` and `meta.legacy.casting`): the
        // spellcast attack in both attack rows and the shoot row as casting, so the legacy side has 5
        // actions x 4 directions.
        const expectedLegacy = view === "pilotos" ? 0 : 20
        if (view === "banguela") {
            const rows = await sprites()
            const legacyAttack = rows.filter((sprite) => sprite.texture.includes("preview-compare-legacy-") && /-attacking[12]-/.test(sprite.key ?? "")).map((sprite) => sprite.total)
            const legacyCast = rows.filter((sprite) => sprite.texture.includes("preview-compare-legacy-") && /-casting-/.test(sprite.key ?? "")).map((sprite) => sprite.total)
            if (legacyAttack.some((total) => total !== 6) || legacyCast.some((total) => total !== 13)) problems.push(`preview banguela: legacy rows are not the class rows (attacks ${legacyAttack}, casting ${legacyCast})`)
            result.legacyRows = { attackFrames: [...new Set(legacyAttack)], castingFrames: [...new Set(legacyCast)] }
        }
        if (atlas.length !== expectedAtlas || legacy.length !== expectedLegacy) problems.push(`preview ${view}: expected ${expectedLegacy} legacy + ${expectedAtlas} atlas animations, got ${legacy.length} + ${atlas.length}`)
        result[view] = { shots, animations: { legacy: legacy.length, atlas: atlas.length }, stepped, attackSpritesOnImpact: `${onImpact}/${attackSprites}` }
    }
    await page.close()
    return result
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
            const game = window.__gri59Game
            const loadOnce = (pilot, kind, run) =>
                new Promise((resolve) => {
                    const probe = `gri59-probe-${pilot.name}-${kind}-${run}`
                    const scene = game.scene.add(probe, {}, true)
                    // Same loader path as the Preloader: the definitions use paths relative to /assets.
                    scene.load.setPath("assets")
                    const bust = `gri59probe=${run}-${Date.now()}`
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
        { pilots: PILOTS, runs: LOAD_RUNS }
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
        window.__gri59Roster = (players, enemies) => {
            const scene = window.__gri59Game.scene.getScene("Game")
            for (const creature of [...scene.playerTeam.getChildren()]) {
                scene.playerTeam.remove(creature, true, true)
            }
            for (const creature of [...scene.enemyTeam.getChildren()]) scene.enemyTeam.remove(creature, true, true)
            const width = scene.scale.width
            const height = scene.scale.height
            const copies = {}
            players.forEach((name, index) => {
                const character = CharacterRegistry.create(name, scene, `gri59-${name}-${index}`)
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
    const game = window.__gri59Game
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
        .waitForFunction(() => window.__gri59Game.scene.getScene("Game").state === "fighting", null, { timeout: 5000 })
        .then(() => true)
        .catch(() => false)
    if (!started) await page.evaluate(() => window.__gri59Game.scene.getScene("Game").requestStartRound())
    await page.waitForFunction(() => window.__gri59Game.scene.getScene("Game").state === "fighting", null, { timeout: 60000 })
}

async function battleChecks() {
    log("battle")
    const page = await openPage()
    await startNewRun(page)
    await installRoster(page)
    // Banguela (atlas) next to the other migrated creatures and to legacy LPC/SVG ones (Megumin and
    // Jadis are LPC casters, Arthas a legacy sheet with its own attack texture).
    const players = ["banguela", "banguela", "dranho", "iago", "megumin", "arthas"]
    const enemies = ["skeleton", "skeleton", "zombie", "armored_skeleton", "skeleton_archer", "zombie"]
    await page.evaluate(({ players, enemies }) => window.__gri59Roster(players, enemies), { players, enemies })
    await sleep(500)
    log("battle", "units")
    const units = await page.evaluate(describeUnits)

    const resourcesOf = (names) =>
        page.evaluate((names) => {
            const game = window.__gri59Game
            return Object.fromEntries(
                names.map((name) => {
                    const texture = game.textures.get(name)
                    const source = texture?.source?.[0]
                    return [name, { textures: game.textures.getTextureKeys().filter((key) => key === name || key.startsWith(`${name}-`)).length, page: source ? `${source.width}x${source.height}` : null, animations: game.anims.anims.keys().filter((key) => key.startsWith(`${name}-`)).length }]
                })
            )
        }, names)
    const resources = await resourcesOf(MIGRATED.map((pilot) => pilot.name))

    // More copies of every migrated creature must not add textures or animation definitions.
    log("battle", "repeats")
    await page.evaluate(({ players, enemies }) => window.__gri59Roster([...players, "banguela", "banguela", "iago"], [...enemies, "skeleton", "zombie"]), { players, enemies })
    const resourcesAfterRepeats = await resourcesOf(MIGRATED.map((pilot) => pilot.name))
    for (const pilot of MIGRATED) {
        if (resources[pilot.name].textures !== 1) problems.push(`battle: ${pilot.name} uses ${resources[pilot.name].textures} textures`)
        if (resources[pilot.name].animations !== 20) problems.push(`battle: ${pilot.name} has ${resources[pilot.name].animations} animation definitions (expected 5 actions x 4 directions)`)
        if (JSON.stringify(resourcesAfterRepeats[pilot.name]) !== JSON.stringify(resources[pilot.name])) problems.push(`battle: repeating ${pilot.name} added resources`)
    }
    await page.evaluate(({ players, enemies }) => window.__gri59Roster(players, enemies), { players, enemies })

    // The fight itself, stepped deterministically.
    log("battle", "fight")
    await startFight(page)
    // Combat capture: a real frame while the round is still being fought, with atlas and legacy units on the field.
    await sleep(2500)
    const captureState = await page.evaluate(() => {
        const scene = window.__gri59Game.scene.getScene("Game")
        const alive = (name) => [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()].filter((creature) => creature.active && creature.name === name).length
        return { state: scene.state, banguela: alive("banguela"), megumin: alive("megumin"), arthas: alive("arthas"), iago: alive("iago"), armored_skeleton: alive("armored_skeleton") }
    })
    await page.locator("canvas").first().screenshot({ path: join(OUT, "battle-banguela.png"), timeout: 120000 })
    const stillFighting = await page.evaluate(() => window.__gri59Game.scene.getScene("Game").state === "fighting")
    if (captureState.state !== "fighting" || !stillFighting) problems.push(`battle capture: taken in state ${captureState.state}, not while fighting`)
    if (!captureState.banguela || !(captureState.megumin || captureState.arthas || captureState.armored_skeleton)) problems.push(`battle capture: atlas and legacy units not both on the field ${JSON.stringify(captureState)}`)
    const combat = await page.evaluate(() => {
        const game = window.__gri59Game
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
                    if (!creature.__gri59Boss) (bodies[creature.name] ??= new Set()).add(`${creature.body.width}x${creature.body.height}@${creature.body.offset.x},${creature.body.offset.y}`)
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
    for (const pilot of MIGRATED) {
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
        if (MIGRATED.some((pilot) => pilot.name === unit.name) && unit.body !== EXPECTED_BODY) problems.push(`battle: ${unit.name} created with body ${unit.body}, expected ${EXPECTED_BODY}`)
        if (MIGRATED.some((pilot) => pilot.name === unit.name) && unit.frame !== "idle_down_0") problems.push(`battle: ${unit.name} created with frame ${unit.frame}`)
    }
    await page.close()
    const { attacks, orbs } = await controlledCombatChecks()
    return { units, resources, resourcesAfterRepeats, attacks, orbs, capture: { ...captureState, stillFightingAfterCapture: stillFighting }, combat }
}

/**
 * Banguela's attacks and Flaming Orbs inside a real round (`fighting`: a projectile launched in any
 * other state is discarded by `Projectile.fireAtAngle`). One Banguela against one zombie that cannot
 * die, the game stepped frame by frame. Every Fireball is followed from its launch: it must leave
 * the expected point toward the target, the target must lose health to Banguela, and the damage
 * text and the hit FX must appear at the target.
 */
async function controlledCombatChecks() {
    log("battle", "controlled combat")
    const page = await openPage()
    await startNewRun(page)
    await installRoster(page)
    await page.evaluate(() => {
        const scene = window.__gri59Game.scene.getScene("Game")
        window.__gri59Roster(["banguela"], ["zombie"])
        const [banguela] = scene.playerTeam.getChildren()
        const [zombie] = scene.enemyTeam.getChildren()
        // Close enough for Banguela's range, so the fight starts with his attacks.
        zombie.body.reset(banguela.x, banguela.y - 140)
    })
    await startFight(page)

    const result = await page.evaluate(async () => {
        const { Fireball } = await import("/src/game/objects/Projectile/Fireball.ts")
        const game = window.__gri59Game
        const scene = game.scene.getScene("Game")
        const banguela = scene.playerTeam.getChildren().find((creature) => creature.name === "banguela")
        const target = scene.enemyTeam.getChildren().find((creature) => creature.name === "zombie")
        const fightingAtStart = scene.state
        game.loop.sleep()
        // Neither side may die, and Banguela must not channel during the attack section.
        for (const creature of [banguela, target]) {
            creature.maxHealth = 1e9
            creature.health = 1e9
        }
        banguela.maxMana = 1e9
        banguela.mana = 0
        banguela.target = target

        let gameMs = 0
        let time = performance.now()
        const step = () => {
            time += 1000 / 60
            gameMs += 1000 / 60
            game.headlessStep(time, 1000 / 60)
        }
        const near = (a, b, distance) => Math.hypot(a.x - b.x, a.y - b.y) <= distance

        // --- instrumentation -----------------------------------------------------------------
        let launchingOrb
        const shots = []
        const fire = Fireball.prototype.fire
        Fireball.prototype.fire = function (to, x, y) {
            const from = { x: x ?? this.owner.x, y: y ?? this.owner.y }
            const result = fire.call(this, to, x, y)
            shots.push({ projectile: this, owner: this.owner?.name, orb: launchingOrb, from, target: to?.name, targetIsCurrent: to === target, gameMs, state: scene.state, positions: [] })
            return result
        }
        const hits = []
        const takeDamage = target.takeDamage
        target.takeDamage = function (damage, attacker, ...rest) {
            const before = this.health
            // Damage numbers are pooled containers (`DamageNumbers`): the one this hit emits is the
            // container whose state changes during this call, never a number still floating from an
            // earlier hit.
            const state = (object) => `${object.visible}|${object.front.text}|${object.x}|${object.y}`
            const numbers = () => scene.children.list.filter((object) => object.front)
            const previous = new Map(numbers().map((object) => [object, state(object)]))
            const dealt = takeDamage.call(this, damage, attacker, ...rest)
            const emitted = numbers()
                .filter((object) => object.visible && previous.get(object) !== state(object))
                .map((object) => ({ text: object.front.text, atTarget: near(object, { x: this.x, y: this.y - 18 }, 4) }))
            // The damage number the game shows is the rounded damage taken (no shield on the target).
            hits.push({ attacker: attacker?.name, before, after: this.health, gameMs, emitted, damage: Math.round(before - this.health) })
            return dealt
        }
        // Hit FX of every damage type go through `Game.onHitFx`: new FX objects, or a burst of the
        // shared particle pool (normal hits: the target's blood).
        const fx = []
        const bursts = []
        const pool = scene.particleBursts
        const burst = pool?.burst
        if (pool) pool.burst = function (style, x, y, ...rest) {
            bursts.push({ style, x, y })
            return burst.call(this, style, x, y, ...rest)
        }
        const onHitFx = scene.onHitFx
        scene.onHitFx = function (type, x, y, victim) {
            const before = new Set(this.children.list)
            const burstsBefore = bursts.length
            const result = onHitFx.call(this, type, x, y, victim)
            const added = this.children.list.filter((object) => !before.has(object)).map((object) => ({ x: object.x, y: object.y }))
            const spawned = [...added, ...bursts.slice(burstsBefore)]
            if (victim === target) fx.push({ gameMs, type, spawned: spawned.length, atTarget: spawned.filter((object) => near(object, target, 40)).length })
            return result
        }
        const attacks = []
        const landAttack = banguela.landAttack
        banguela.landAttack = function () {
            const anim = this.anims.currentAnim
            attacks.push({ key: anim?.key, frame: this.anims.currentFrame?.index, frames: this.anims.getTotalFrames(), landMs: gameMs, from: { x: this.x, y: this.y } })
            return landAttack.call(this)
        }
        const starts = []
        const ends = []
        const onStart = (anim) => anim.key.includes("-attacking") && starts.push({ key: anim.key, gameMs })
        const onEnd = (anim) => anim.key.includes("-attacking") && ends.push({ key: anim.key, gameMs })
        banguela.on("animationstart", onStart)
        banguela.on("animationcomplete", onEnd)
        const follow = () => {
            for (const shot of shots) {
                if (shot.positions.length < 6 && shot.projectile.active) shot.positions.push({ x: shot.projectile.x, y: shot.projectile.y })
            }
        }

        // --- attacks ----------------------------------------------------------------------------
        try {
            while (attacks.length < 6 && gameMs < 15000 && scene.state === "fighting") {
                step()
                follow()
            }
            // Let the last fireball reach the target.
            for (let index = 0; index < 60 && scene.state === "fighting"; index++) {
                step()
                follow()
            }
            const attackShots = shots.filter((shot) => shot.orb === undefined)
            const attackHits = hits.filter((hit) => hit.attacker === "banguela")
            const attackSummary = attacks.slice(0, 6).map((attack, index) => {
                const variant = attack.key?.split("-")[1]
                const start = starts.filter((entry) => entry.key === attack.key && entry.gameMs <= attack.landMs).at(-1)
                const end = ends.find((entry) => entry.key === attack.key && entry.gameMs >= attack.landMs)
                const shot = attackShots[index]
                return {
                    variant,
                    landed: { frame: attack.frame, frames: attack.frames, key: attack.key },
                    configuredImpact: variant ? banguela.getAttackAnimationImpactFrame(variant) : null,
                    durationMs: start && end ? Math.round(end.gameMs - start.gameMs) : null,
                    expectedMs: Math.round(1000 / banguela.getAttackingSpeed()),
                    from: { x: Math.round(attack.from.x), y: Math.round(attack.from.y) },
                    shot: shot && {
                        owner: shot.owner,
                        state: shot.state,
                        from: { x: Math.round(shot.from.x), y: Math.round(shot.from.y) },
                        target: shot.target,
                        positions: shot.positions.map((point) => ({ x: Math.round(point.x), y: Math.round(point.y) })),
                    },
                }
            })
            const attackResult = { fightingAtStart, variants: attacks.map((attack) => attack.key?.split("-")[1]), results: attackSummary, hits: attackHits, fx: fx.slice(), targetAt: { x: Math.round(target.x), y: Math.round(target.y) } }

            // --- Flaming Orbs ---------------------------------------------------------------------
            const perRoundBefore = new Set(scene.perRoundFx.getChildren())
            const prepared = []
            const delayedCall = scene.time.delayedCall
            scene.time.delayedCall = function (delay, callback, ...rest) {
                const index = prepared.length
                const orb = scene.perRoundFx.getChildren().at(-1)
                // Only the timers that come with a new orb are orb launches.
                if (!orb || perRoundBefore.has(orb) || prepared.some((entry) => entry.orb === orb)) return delayedCall.call(this, delay, callback, ...rest)
                prepared.push({ index, orb, x: orb.x, y: orb.y, delayMs: Math.round(delay * 10) / 10, castMs: gameMs })
                return delayedCall.call(
                    this,
                    delay,
                    function (...args) {
                        launchingOrb = index
                        try {
                            return callback.apply(this, args)
                        } finally {
                            launchingOrb = undefined
                        }
                    },
                    ...rest
                )
            }
            // No basic attack while the orbs fly (only their fireballs hit the target): the current
            // attack ends first, then no new one starts.
            while (banguela.attacking && scene.state === "fighting") {
                step()
                follow()
            }
            for (let index = 0; index < 60 && scene.state === "fighting"; index++) {
                step()
                follow()
            }
            const startAttack = banguela.startAttack
            banguela.startAttack = () => {}
            const hitsBeforeOrbs = hits.length
            const fxBeforeOrbs = fx.length
            const castMs = gameMs
            try {
                banguela.castAbility()
            } finally {
                scene.time.delayedCall = delayedCall
            }
            const shotsAtCast = shots.filter((shot) => shot.orb !== undefined).length
            while (gameMs - castMs < 2500 && scene.state === "fighting") {
                step()
                follow()
            }
            const orbShots = shots.filter((shot) => shot.orb !== undefined)
            const orbResult = {
                state: scene.state,
                frameMs: Math.round((1000 / 60) * 10) / 10,
                prepared: prepared.map(({ orb, ...entry }) => entry),
                shotsAtCast,
                fired: orbShots.map((shot) => ({
                    orb: shot.orb,
                    owner: shot.owner,
                    state: shot.state,
                    afterCastMs: Math.round((shot.gameMs - castMs) * 10) / 10,
                    from: shot.from,
                    target: shot.target,
                    targetIsCurrent: shot.targetIsCurrent,
                    positions: shot.positions.map((point) => ({ x: Math.round(point.x), y: Math.round(point.y) })),
                })),
                hits: hits.slice(hitsBeforeOrbs),
                fx: fx.slice(fxBeforeOrbs),
                leftover: scene.perRoundFx.getChildren().filter((object) => !perRoundBefore.has(object) && object.active).length,
                targetAt: { x: Math.round(target.x), y: Math.round(target.y) },
            }
            banguela.startAttack = startAttack
            return { attacks: attackResult, orbs: orbResult }
        } finally {
            Fireball.prototype.fire = fire
            target.takeDamage = takeDamage
            scene.onHitFx = onHitFx
            if (pool) pool.burst = burst
            banguela.landAttack = landAttack
            banguela.off("animationstart", onStart)
            banguela.off("animationcomplete", onEnd)
            game.loop.wake()
        }
    })
    await page.close()

    const { attacks, orbs } = result
    /** The projectile left `from` and moved toward the target (closer after a few steps). */
    const leftToward = (shot, targetAt) => {
        if (!shot?.positions?.length) return false
        const first = shot.positions[0]
        const last = shot.positions.at(-1)
        const startDistance = Math.hypot(shot.from.x - targetAt.x, shot.from.y - targetAt.y)
        return Math.hypot(first.x - shot.from.x, first.y - shot.from.y) <= 12 && Math.hypot(last.x - targetAt.x, last.y - targetAt.y) < startDistance
    }
    if (attacks.fightingAtStart !== "fighting") problems.push(`controlled combat: started in state ${attacks.fightingAtStart}`)
    if (attacks.results.length < 6) problems.push(`attack banguela: only ${attacks.results.length} attacks landed in the round`)
    if (!attacks.variants.includes("attacking1") || !attacks.variants.includes("attacking2")) problems.push(`attack banguela: played ${attacks.variants} (expected attacking1 and attacking2)`)
    for (const attack of attacks.results) {
        if (attack.landed.frame !== attack.configuredImpact) problems.push(`attack banguela ${attack.variant}: landed on frame ${attack.landed.frame}, configured ${attack.configuredImpact}`)
        if (attack.durationMs !== null && Math.abs(attack.durationMs - attack.expectedMs) > 2 * (1000 / 60)) problems.push(`attack banguela ${attack.variant}: lasted ${attack.durationMs} ms, expected ${attack.expectedMs}`)
        const shot = attack.shot
        if (!shot || shot.owner !== "banguela" || shot.state !== "fighting" || Math.abs(shot.from.x - attack.from.x) > 1 || Math.abs(shot.from.y - attack.from.y) > 1) problems.push(`attack banguela ${attack.variant}: fireball ${JSON.stringify(shot)} not launched in combat from ${JSON.stringify(attack.from)}`)
        else if (!leftToward(shot, attacks.targetAt)) problems.push(`attack banguela ${attack.variant}: the fireball did not leave ${JSON.stringify(shot.from)} toward the target`)
    }
    const attackHits = attacks.hits
    if (attackHits.length < attacks.results.length) problems.push(`attack banguela: ${attackHits.length} hits for ${attacks.results.length} fireballs`)
    for (const hit of attackHits) {
        if (!(hit.after < hit.before)) problems.push(`attack banguela: the target did not lose health (${hit.before} -> ${hit.after})`)
        if (hit.emitted.length !== 1 || hit.emitted[0].text !== String(hit.damage) || !hit.emitted[0].atTarget) problems.push(`attack banguela: the hit emitted ${JSON.stringify(hit.emitted)}, not one damage number "${hit.damage}" at the target`)
    }
    if (attacks.fx.length < attackHits.length || attacks.fx.some((entry) => entry.atTarget === 0)) problems.push(`attack banguela: hit FX ${JSON.stringify(attacks.fx)} not at the target for every hit`)

    if (orbs.state !== "fighting") problems.push(`flaming orbs: the round ended (${orbs.state}) before the orbs fired`)
    if (!orbs.prepared.length) problems.push("flaming orbs: no orb prepared")
    if (orbs.prepared.length !== orbs.fired.length) problems.push(`flaming orbs: ${orbs.fired.length} fireballs for ${orbs.prepared.length} orbs`)
    if (orbs.shotsAtCast !== 0) problems.push("flaming orbs: fireballs launched at the cast instead of after the delay")
    const launchesPerOrb = orbs.prepared.map((orb) => orbs.fired.filter((shot) => shot.orb === orb.index).length)
    if (launchesPerOrb.some((count) => count !== 1)) problems.push(`flaming orbs: launches per orb ${launchesPerOrb}`)
    for (const shot of orbs.fired) {
        const orb = orbs.prepared[shot.orb]
        if (!orb || shot.owner !== "banguela" || shot.state !== "fighting") {
            problems.push(`flaming orbs: fireball ${JSON.stringify(shot)} not launched in combat by an orb timer`)
            continue
        }
        if (shot.from.x !== orb.x || shot.from.y !== orb.y) problems.push(`flaming orbs: orb ${orb.index} at ${orb.x},${orb.y} launched from ${shot.from.x},${shot.from.y}`)
        if (!(shot.afterCastMs >= orb.delayMs - 0.01 && shot.afterCastMs <= orb.delayMs + orbs.frameMs + 0.01)) problems.push(`flaming orbs: orb ${orb.index} programmed for ${orb.delayMs} ms launched at ${shot.afterCastMs} ms of game time`)
        if (!shot.targetIsCurrent) problems.push(`flaming orbs: fireball aimed at ${shot.target}, not at Banguela's target`)
        if (!leftToward(shot, orbs.targetAt)) problems.push(`flaming orbs: orb ${orb.index} fireball did not leave its orb toward the target`)
    }
    if (orbs.hits.length !== orbs.fired.length) problems.push(`flaming orbs: ${orbs.hits.length} hits for ${orbs.fired.length} fireballs`)
    for (const hit of orbs.hits) {
        if (hit.attacker !== "banguela" || !(hit.after < hit.before)) problems.push(`flaming orbs: hit ${JSON.stringify(hit)} took no health from the target`)
        if (hit.emitted.length !== 1 || hit.emitted[0].text !== String(hit.damage) || !hit.emitted[0].atTarget) problems.push(`flaming orbs: the hit emitted ${JSON.stringify(hit.emitted)}, not one damage number "${hit.damage}" at the target`)
    }
    if (orbs.fx.length < orbs.hits.length || orbs.fx.some((entry) => entry.atTarget === 0)) problems.push(`flaming orbs: hit FX ${JSON.stringify(orbs.fx)} not at the target for every hit`)
    if (orbs.leftover !== 0) problems.push(`flaming orbs: ${orbs.leftover} orbs left after launching`)
    return { attacks, orbs }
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

const readRun = () => {
    const game = window.__gri59Game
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
        textures: Object.fromEntries(["dranho", "iago", "zombie", "skeleton", "banguela"].map((name) => {
            const source = game.textures.get(name)?.source?.[0]
            return [name, source ? `${source.width}x${source.height}` : null]
        })),
        banguelaAttack: scene.playerTeam.getChildren().find((creature) => creature.name === "banguela")?.getAttackingAnimation() ?? null,
        legacyChoice: localStorage.getItem("legacy-creature-visuals"),
    }
}

/** Frame cost of a fixed fight: only consecutive frames in `fighting` with the whole roster alive. */
async function measureCost(page, pilot, label) {
    await installRoster(page)
    const players = pilot.kind === "character" ? Array.from({ length: COPIES }, () => pilot.name) : ["arthas", "arthas", "fandral"]
    const enemies = pilot.kind === "monster" ? Array.from({ length: COPIES }, () => pilot.name) : ["skeleton", "skeleton", "skeleton"]
    await page.evaluate(({ players, enemies }) => window.__gri59Roster(players, enemies), { players, enemies })
    await sleep(300)
    await startFight(page)
    const sample = await page.evaluate(async (seconds) => {
        const game = window.__gri59Game
        const scene = game.scene.getScene("Game")
        const roster = [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()]
        // Nobody dies while measuring: the roster stays the reference composition. Abilities are off:
        // Flaming Orbs piles up lit orbs and fireballs (the same with either visual) and would measure
        // the ability, not the sprite.
        // Banguela's attacks still play (the sprite cost being measured) but launch no lit fireball:
        // under the software renderer of the headless browser the projectile lights, not the
        // sprites, set the frame time.
        for (const creature of roster) {
            creature.takeDamage = () => 0
            creature.castAbility = () => undefined
            if (creature.name === "banguela") creature.landAttack = () => undefined
        }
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
    await page.waitForFunction(() => window.__gri59Game.scene.getScene("Game").state === "idle", null, { timeout: 60000 }).catch(() => undefined)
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
    // A run with some state to carry over: Iago and Dranho on the team, then saved.
    await installRoster(page)
    await page.evaluate(() => {
        const scene = window.__gri59Game.scene.getScene("Game")
        window.__gri59Roster(["banguela", "iago", "dranho"], ["skeleton", "zombie"])
        scene.playerTeam.saveCurrentCharacters()
        scene.saveProgress()
    })
    const start = await page.evaluate(readRun)

    const cost = {}
    for (const pilot of PILOTS) cost[pilot.name] = { atlas: await measureCost(page, pilot, "atlas") }

    // Reversal: every pilot back to its legacy visual.
    await page.evaluate(() => {
        const scene = window.__gri59Game.scene.getScene("Game")
        window.__gri59Roster(["banguela", "iago", "dranho"], ["skeleton", "zombie"])
        scene.playerTeam.saveCurrentCharacters()
        scene.saveProgress()
    })
    const beforeSwitch = await page.evaluate(readRun)
    await switchVisuals(page, PILOTS.map((pilot) => pilot.name))
    const asLegacy = await page.evaluate(readRun)
    await page.locator("canvas").first().screenshot({ path: join(OUT, "reversal-legacy.png"), timeout: 120000 })
    for (const pilot of PILOTS) cost[pilot.name].legacy = await measureCost(page, pilot, "legacy")

    await page.evaluate(() => {
        const scene = window.__gri59Game.scene.getScene("Game")
        window.__gri59Roster(["banguela", "iago", "dranho"], ["skeleton", "zombie"])
        scene.playerTeam.saveCurrentCharacters()
        scene.saveProgress()
    })
    const beforeBack = await page.evaluate(readRun)
    await switchVisuals(page, [])
    const backToAtlas = await page.evaluate(readRun)
    await page.locator("canvas").first().screenshot({ path: join(OUT, "reversal-atlas.png"), timeout: 120000 })

    const sameRun = (left, right, label) => {
        for (const key of RUN_KEYS) if (left.stored[key] !== right.stored[key]) problems.push(`reversal ${label}: run key "${key}" changed`)
        if (JSON.stringify(left.hydrated) !== JSON.stringify(right.hydrated)) problems.push(`reversal ${label}: hydrated run differs ${JSON.stringify(left.hydrated)} vs ${JSON.stringify(right.hydrated)}`)
    }
    sameRun(beforeSwitch, asLegacy, "to legacy")
    sameRun(beforeBack, backToAtlas, "back to atlas")
    // Only Banguela goes back to his LPC sheet; the other migrated creatures keep their atlas.
    if (!/^832x/.test(asLegacy.textures.banguela ?? "")) problems.push(`reversal: legacy Banguela sheet not loaded ${JSON.stringify(asLegacy.textures)}`)
    for (const name of ["dranho", "iago", "zombie", "skeleton"]) if (asLegacy.textures[name] !== start.textures[name]) problems.push(`reversal: ${name} changed visual with Banguela (${asLegacy.textures[name]} vs ${start.textures[name]})`)
    // With the legacy sheet the class plays its spellcast attack again.
    if (asLegacy.banguelaAttack !== "attacking" || start.banguelaAttack === "attacking") problems.push(`reversal: Banguela attacks with ${start.banguelaAttack} (atlas) and ${asLegacy.banguelaAttack} (legacy)`)
    if (JSON.stringify(backToAtlas.textures) !== JSON.stringify(start.textures)) problems.push(`reversal: atlas textures not restored ${JSON.stringify(backToAtlas.textures)}`)
    if (backToAtlas.legacyChoice !== null) problems.push("reversal: the legacy choice was not cleared")
    await page.close()
    const summary = (run) => ({ hydrated: run.hydrated, textures: run.textures, legacyChoice: run.legacyChoice })
    return { cost, reversal: { start: summary(start), beforeSwitch: summary(beforeSwitch), asLegacy: summary(asLegacy), beforeBack: summary(beforeBack), backToAtlas: summary(backToAtlas) } }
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
writeFileSync(join(OUT, "banguela-check.json"), `${JSON.stringify(evidence, null, 2)}\n`)
log("ok", evidence.ok, "problems", problems.length)
if (problems.length) console.log(problems.join("\n"))
await browser.close()
process.exit(evidence.ok ? 0 : 1)
