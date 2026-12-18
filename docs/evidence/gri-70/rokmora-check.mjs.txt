// GRI-70 evidence: Rokmora migrated from his standard SVG sheet to his rig atlas, in /preview and in
// real fights, next to the other migrated creatures (Dranho, Iago, Zombie, Skeleton) and to creatures
// that keep their legacy visuals.
//
//   GF_URL=http://127.0.0.1:7170/ GF_OUT=<dir> node rokmora-check.mjs
//
// Adapted from docs/evidence/gri-61/reno-check.mjs (left untouched: it documents GRI-61). Runs
// against the Vite dev server of this branch and imports the game registries from it (/src/...).
//
// 1. Preview: /preview/creature-rokmora (legacy SVG | atlas, five actions) and /preview/creature-pilotos.
//    Captures, frame stepping, realign and impact.
// 2. Load: Rokmora's SVG sheet and atlas N times in a probe scene of the running game.
// 3. Battle (atlas): Rokmora with migrated and legacy creatures. Texture, initial frame, size, origin,
//    body, depth, animations, repeats, and his attacks through the game's own attack path with the
//    real Circle of Stars: on the impact frame of each attack an Archer star is added around Rokmora,
//    and it leaves from the constellation around him toward the target.
// 4. Battle cost: 6 Rokmoras with the atlas and with the SVG sheet (debug menu switch).
// 5. Reversal: the debug menu switches Rokmora to his SVG sheet and old portrait and back; the saved
//    run and the hydrated run must not change, and the other migrated creatures keep their atlas.
import { chromium } from "playwright"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import os from "node:os"

const URL = process.env.GF_URL ?? "http://127.0.0.1:7170/"
const OUT = process.env.GF_OUT ?? dirname(fileURLToPath(import.meta.url))
const LOAD_RUNS = Number(process.env.GF_LOAD_RUNS ?? 7)
const COST_SECONDS = Number(process.env.GF_COST_SECONDS ?? 20)
const COPIES = Number(process.env.GF_COPIES ?? 6)
/** Minimum frames of one contiguous reference segment for a cost sample to count. */
const MIN_COST_FRAMES = Number(process.env.GF_MIN_COST_FRAMES ?? 60)
/** Arcade body of every creature at base scale: the full 64x64 frame, no offset. */
const EXPECTED_BODY = "64x64@0,0"
mkdirSync(OUT, { recursive: true })

/** The committed files of this migration, hashed: the load rows prove which bytes were measured. */
const ASSETS = process.env.GF_ASSETS ?? "/work/public/assets"
const ATLAS_FILES = { texture: "spritesheets/characters/rokmora.png", json: "spritesheets/characters/rokmora.json", legacy: "spritesheets/characters/rokmora.svg" }
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex")
const ASSET_HASHES = Object.fromEntries(Object.entries(ATLAS_FILES).map(([key, file]) => [key, existsSync(join(ASSETS, file)) ? sha256(readFileSync(join(ASSETS, file))) : null]))

/** Every creature that plays a rig atlas after GRI-70 (the pilots view and the shared-resource checks use them all). */
const MIGRATED = [
    { name: "dranho", kind: "character", legacy: { path: "spritesheets/characters/dranho.svg", layout: "svg" } },
    { name: "iago", kind: "character", legacy: { path: "spritesheets/characters/iago.svg", layout: "svg" } },
    { name: "zombie", kind: "monster", legacy: { path: "spritesheets/monsters/zombie.png", layout: "lpc" } },
    { name: "skeleton", kind: "monster", legacy: { path: "spritesheets/monsters/skeleton.png", layout: "lpc" } },
    { name: "rokmora", kind: "character", legacy: { path: "spritesheets/characters/rokmora.svg", layout: "svg" } },
]
/** Rig atlases integrated on main besides those above (GRI-46..66): only the pilots view shows them here. */
const OTHER_ATLASES = ["jadis", "demonic", "arthas", "lalatina", "mordred", "maximus", "dracula", "laherce", "megumin", "zairon", "lizwan", "vania", "chichi", "frank", "reno", "banguela", "rukia", "ymir"]
/** The creature this change migrates. */
const ROKMORA = MIGRATED.find((creature) => creature.name === "rokmora")
const PILOTS = [ROKMORA]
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
        Object.defineProperty(window, "__gri70Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
    })
    return page
}

async function startNewRun(page) {
    await page.goto(URL, { timeout: 300000 })
    await page.getByRole("button", { name: "Nova Masmorra" }).click()
    await waitGame(page)
}

async function waitGame(page) {
    await page.getByRole("button", { name: "Open debug menu" }).waitFor({ timeout: 180000 })
    await page.waitForFunction(() => window.__gri70Game?.scene?.getScene("Game")?.sys?.isActive(), null, { timeout: 60000 })
    await sleep(1500)
}

// ---------------------------------------------------------------------------------------------
// 1. Preview
// ---------------------------------------------------------------------------------------------
async function previewChecks() {
    const page = await openPage(previewContext)
    const result = {}
    const activeScene = () => page.waitForFunction(() => window.__gri70Game?.scene?.getScenes(true)?.[0]?.sys?.isActive(), null, { timeout: 120000 })
    const sprites = () =>
        page.evaluate(() => {
            const scene = window.__gri70Game.scene.getScenes(true)[0]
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
            const scene = window.__gri70Game.scene.getScenes(true)[0]
            return scene.children.list.filter((object) => object.type === "Text" && / impacto$/.test(object.text)).length
        })

    for (const view of [...PILOTS.map((pilot) => pilot.name), "pilotos"]) {
        log("preview", view)
        await page.goto(new globalThis.URL(`/preview/creature-${view}`, URL).href, { timeout: 300000 })
        await activeScene()
        await sleep(1200)
        const shots = []
        // With the nine atlases now on main, the pilots view at 4x needs a framebuffer larger than
        // headless SwiftShader allocates ("Incomplete Attachment"): that view is captured at 1x and 2x.
        for (const zoom of view === "pilotos" ? ["1x (escala real)", "2x"] : ["1x (escala real)", "2x", "4x"]) {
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
        // With the sixteen atlases now on main, every SwiftShader frame of the pilots view takes seconds
        // and its stepping run never ends here: the frame stepping is checked on the rokmora view, and the
        // pilots view keeps its captures, the realign and the impact check.
        for (let step = 0; step < (view === "pilotos" ? 0 : 6); step++) {
            stepped.push((await sprites()).filter((sprite) => sprite.key?.endsWith("-attacking1-down")).map((sprite) => `${sprite.frame}/${sprite.total}`))
            if (step === 3) {
                await page.locator("canvas").first().screenshot({ path: join(OUT, `preview-${view}-stepped.png`), timeout: 120000 })
                shots.push(`preview-${view}-stepped.png`)
            }
            await page.getByRole("button", { name: "Próximo quadro" }).click()
            await sleep(120)
        }
        if (view !== "pilotos" && new Set(stepped.map((frames) => frames.join())).size < 2) problems.push(`preview ${view}: stepping did not advance the paused animations`)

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

        const expectedAtlas = view === "pilotos" ? (MIGRATED.length + OTHER_ATLASES.length) * 20 : 20
        // The SVG sheet has all five actions: 5 actions x 4 directions on the legacy side too.
        const expectedLegacy = view === "pilotos" ? 0 : 20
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
            const game = window.__gri70Game
            const loadOnce = (pilot, kind, run) =>
                new Promise((resolve) => {
                    const probe = `gri70-probe-${pilot.name}-${kind}-${run}`
                    const scene = game.scene.add(probe, {}, true)
                    // Same loader path as the Preloader: the definitions use paths relative to /assets.
                    scene.load.setPath("assets")
                    const bust = `gri70probe=${run}-${Date.now()}`
                    const probeKey = (key) => `${probe}:${key}`
                    const busted = (value) => (typeof value === "string" && value.includes("spritesheets/") ? `${value}${value.includes("?") ? "&" : "?"}${bust}` : value)
                    const calls = []
                    const urls = []
                    const load = new Proxy(scene.load, {
                        get(target, property) {
                            const value = Reflect.get(target, property)
                            if (typeof value !== "function") return value
                            return (key, ...rest) => {
                                calls.push(String(property))
                                for (const argument of rest) if (typeof argument === "string" && argument.includes("spritesheets/")) urls.push(argument)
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
                        resolve({ ms: elapsed, page: source ? { width: source.width, height: source.height } : null, ready, calls, urls })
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
                    // The bytes the dev server served for those files, hashed like the committed ones.
                    const files = {}
                    for (const url of new Set(last.urls)) {
                        const bytes = await (await fetch(`/assets/${url}`, { cache: "no-store" })).arrayBuffer()
                        const digest = await crypto.subtle.digest("SHA-256", bytes)
                        files[url.split("?")[0]] = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("")
                    }
                    rows.push({ creature: pilot.name, visual: kind, layout: kind === "legacy" ? pilot.legacy.layout : "atlas", loaderCalls: last.calls, samples, notReady, page: last.page, files })
                }
            }
            return rows
        },
        { pilots: PILOTS, runs: LOAD_RUNS }
    )
    await page.close()
    for (const row of result) {
        if (row.notReady > 0 || row.samples.length !== LOAD_RUNS) problems.push(`load ${row.creature} ${row.visual}: ${row.notReady} of ${LOAD_RUNS} loads ended without the data to animate`)
        const expected = row.visual === "atlas" ? { [ATLAS_FILES.texture]: ASSET_HASHES.texture, [ATLAS_FILES.json]: ASSET_HASHES.json } : { [ATLAS_FILES.legacy]: ASSET_HASHES.legacy }
        if (JSON.stringify(row.files) !== JSON.stringify(expected)) problems.push(`load ${row.creature} ${row.visual}: measured files ${JSON.stringify(row.files)}, committed ${JSON.stringify(expected)}`)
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
        window.__gri70Roster = (players, enemies) => {
            const scene = window.__gri70Game.scene.getScene("Game")
            for (const creature of [...scene.playerTeam.getChildren()]) {
                scene.playerTeam.remove(creature, true, true)
            }
            for (const creature of [...scene.enemyTeam.getChildren()]) scene.enemyTeam.remove(creature, true, true)
            const width = scene.scale.width
            const height = scene.scale.height
            const copies = {}
            players.forEach((name, index) => {
                const character = CharacterRegistry.create(name, scene, `gri70-${name}-${index}`)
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
    const game = window.__gri70Game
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
        .waitForFunction(() => window.__gri70Game.scene.getScene("Game").state === "fighting", null, { timeout: 5000 })
        .then(() => true)
        .catch(() => false)
    if (!started) await page.evaluate(() => window.__gri70Game.scene.getScene("Game").requestStartRound())
    await page.waitForFunction(() => window.__gri70Game.scene.getScene("Game").state === "fighting", null, { timeout: 60000 })
}

async function battleChecks() {
    log("battle")
    const page = await openPage()
    await startNewRun(page)
    await installRoster(page)
    // Rokmora and the other migrated creatures with legacy ones (Arthas keeps his LPC sheet, Fandral his SVG sheet).
    const players = ["rokmora", "rokmora", "dranho", "iago", "arthas", "fandral"]
    const enemies = ["skeleton", "skeleton", "zombie", "armored_skeleton", "slime"]
    await page.evaluate(({ players, enemies }) => window.__gri70Roster(players, enemies), { players, enemies })
    await sleep(500)
    log("battle", "units")
    const units = await page.evaluate(describeUnits)

    const resources = await page.evaluate((names) => {
        const game = window.__gri70Game
        return Object.fromEntries(
            names.map((name) => {
                const texture = game.textures.get(name)
                const source = texture?.source?.[0]
                return [name, { textures: game.textures.getTextureKeys().filter((key) => key === name || key.startsWith(`${name}-`)).length, page: source ? `${source.width}x${source.height}` : null, animations: game.anims.anims.keys().filter((key) => key.startsWith(`${name}-`)).length }]
            })
        )
    }, MIGRATED.map((pilot) => pilot.name))

    // More copies of every migrated creature must not add textures or animation definitions.
    log("battle", "repeats")
    await page.evaluate(({ players, enemies }) => window.__gri70Roster([...players, "rokmora", "iago", "dranho"], [...enemies, "skeleton", "zombie"]), { players, enemies })
    const resourcesAfterRepeats = await page.evaluate((names) => {
        const game = window.__gri70Game
        return Object.fromEntries(names.map((name) => [name, { textures: game.textures.getTextureKeys().filter((key) => key === name || key.startsWith(`${name}-`)).length, animations: game.anims.anims.keys().filter((key) => key.startsWith(`${name}-`)).length }]))
    }, MIGRATED.map((pilot) => pilot.name))
    for (const pilot of MIGRATED) {
        if (resources[pilot.name].textures !== 1) problems.push(`battle: ${pilot.name} uses ${resources[pilot.name].textures} textures`)
        if (resources[pilot.name].animations !== 20) problems.push(`battle: ${pilot.name} has ${resources[pilot.name].animations} animation definitions (expected 5 actions x 4 directions)`)
        if (JSON.stringify(resourcesAfterRepeats[pilot.name]) !== JSON.stringify({ textures: resources[pilot.name].textures, animations: resources[pilot.name].animations })) problems.push(`battle: repeating ${pilot.name} added resources`)
    }
    // Circle of Stars in a real round (state "fighting"): one atlas Rokmora against one controlled
    // skeleton. Nothing on Rokmora is stubbed (attack choice, landAttack, constellations, stars, their
    // hit): the script only watches. Rokmora is kept alive and the skeleton is given a large health
    // pool so several attacks land on the same target through the Archer constellation.
    log("battle", "attacks")
    await page.evaluate(() => window.__gri70Roster(["rokmora"], ["skeleton"]))
    await page.evaluate(() => {
        const scene = window.__gri70Game.scene.getScene("Game")
        const [rokmora] = scene.playerTeam.getChildren()
        const [target] = scene.enemyTeam.getChildren()
        rokmora.body.reset(scene.scale.width * 0.5, scene.scale.height * 0.7)
        target.body.reset(scene.scale.width * 0.3, scene.scale.height * 0.4)
    })
    await startFight(page)
    const attacks = await page.evaluate(() => {
        const game = window.__gri70Game
        const scene = game.scene.getScene("Game")
        const rokmora = scene.playerTeam.getChildren().find((creature) => creature.name === "rokmora")
        const target = scene.enemyTeam.getChildren()[0]
        rokmora.takeDamage = () => 0
        target.maxHealth = 1e7
        target.health = 1e7
        const swings = []
        const launches = []
        const hits = []
        let step = 0
        const realLand = rokmora.landAttack
        const realLaunch = rokmora.launchArcherStarProjectile
        rokmora.landAttack = function (...args) {
            const action = this.anims.currentAnim?.key?.split("-")[1]
            const starsBefore = this.orbitingArcherStars.length
            const record = {
                step,
                state: scene.state,
                key: this.anims.currentAnim?.key,
                frame: this.anims.currentFrame?.index,
                configuredImpact: this.getAttackAnimationImpactFrame(action),
                constellation: this.activeConstellation,
                rokmoraAt: { x: this.x, y: this.y },
            }
            realLand.apply(this, args)
            record.starAdded = this.orbitingArcherStars.length - starsBefore
            swings.push(record)
        }
        rokmora.launchArcherStarProjectile = function (starTarget, x, y, size) {
            // The star leaves from its place in the constellation that orbits Rokmora.
            launches.push({ step, from: { x, y }, rokmoraAt: { x: this.x, y: this.y }, targetIsAttackTarget: starTarget === target })
            return realLaunch.call(this, starTarget, x, y, size)
        }
        const realTakeDamage = target.takeDamage
        target.takeDamage = function (damage, source, type, crit, emit, from, ...rest) {
            const before = this.health
            const result = realTakeDamage.call(this, damage, source, type, crit, emit, from, ...rest)
            if (source === rokmora) hits.push({ step, damage: Math.round(damage), type, source: from, healthBefore: Math.round(before), healthAfter: Math.round(this.health) })
            return result
        }
        game.loop.sleep()
        let time = performance.now()
        try {
            while (step < 60 * 40 && scene.state === "fighting" && (launches.length < 3 || swings.length < 6)) {
                time += 1000 / 60
                step += 1
                game.headlessStep(time, 1000 / 60)
            }
        } finally {
            rokmora.landAttack = realLand
            rokmora.launchArcherStarProjectile = realLaunch
            target.takeDamage = realTakeDamage
            game.loop.wake()
        }
        const round = (point) => (point ? { x: Math.round(point.x * 10) / 10, y: Math.round(point.y * 10) / 10 } : point)
        const result = {
            swings: swings.map((swing) => ({ ...swing, rokmoraAt: round(swing.rokmoraAt) })),
            launches: launches.map((launch) => ({ ...launch, from: round(launch.from), rokmoraAt: round(launch.rokmoraAt), offset: round({ x: launch.from.x - launch.rokmoraAt.x, y: launch.from.y - launch.rokmoraAt.y }) })),
            hits,
            steps: step,
        }
        scene.resetFloor?.()
        return result
    })
    await page.waitForFunction(() => window.__gri70Game.scene.getScene("Game").state === "idle", null, { timeout: 300000 }).catch(() => problems.push("attacks: the round did not go back to idle"))
    await sleep(1500)
    if (attacks.swings.length < 6) problems.push(`attacks: ${attacks.swings.length} attacks in ${attacks.steps} steps, expected 6`)
    for (const [index, swing] of attacks.swings.entries()) {
        const label = `attack ${index + 1} (${swing.key})`
        if (swing.state !== "fighting") problems.push(`${label}: landed in state ${swing.state}`)
        if (swing.frame !== swing.configuredImpact) problems.push(`${label}: landed on frame ${swing.frame}, configured ${swing.configuredImpact}`)
        // Under the Archer constellation each landed attack adds one star to it, on the impact frame.
        if (swing.constellation === "archer" && swing.starAdded !== 1) problems.push(`${label}: ${swing.starAdded} stars added under the Archer constellation`)
        if (swing.constellation !== "archer" && swing.starAdded !== 0) problems.push(`${label}: a star was added under the ${swing.constellation} constellation`)
    }
    // Rokmora keeps the game's default attack choice (the same draws with either visual): every swing is
    // one of the two staff strikes, each checked above on its own impact frame.
    const variants = attacks.swings.map((swing) => swing.key?.split("-")[1])
    if (variants.some((variant) => variant !== "attacking1" && variant !== "attacking2")) problems.push(`attacks: ${variants.join()}, expected only the two staff strikes`)
    if (attacks.launches.length < 1) problems.push("attacks: no Archer star was launched")
    for (const [index, launch] of attacks.launches.entries()) {
        // The constellation orbits around Rokmora's head: an ellipse a few dozen pixels around him.
        if (Math.abs(launch.offset.x) > 48 || launch.offset.y > 0 || launch.offset.y < -48) problems.push(`star ${index + 1}: left from ${JSON.stringify(launch.offset)} relative to Rokmora, outside his constellation`)
        if (!launch.targetIsAttackTarget) problems.push(`star ${index + 1}: not launched at the attack target`)
    }
    const starHits = attacks.hits.filter((hit) => hit.source !== "Attack")
    if (starHits.length < 1) problems.push(`attacks: no Archer star hit the target (${JSON.stringify(attacks.hits.map((hit) => hit.source))})`)
    for (const hit of attacks.hits) if (!(hit.healthAfter < hit.healthBefore)) problems.push(`hit at step ${hit.step}: target health ${hit.healthBefore} -> ${hit.healthAfter}`)

    await page.evaluate(({ players, enemies }) => window.__gri70Roster(players, enemies), { players, enemies })
    // The fight itself, stepped deterministically.
    log("battle", "fight")
    await startFight(page)
    // Combat capture: a real frame while the round is still being fought, with atlas and legacy units on the field.
    await sleep(2500)
    const captureState = await page.evaluate(() => {
        const scene = window.__gri70Game.scene.getScene("Game")
        const alive = (name) => [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()].filter((creature) => creature.active && creature.name === name).length
        return { state: scene.state, rokmora: alive("rokmora"), skeleton: alive("skeleton"), zombie: alive("zombie"), iago: alive("iago"), armored_skeleton: alive("armored_skeleton"), arthas: alive("arthas"), fandral: alive("fandral") }
    })
    await page.locator("canvas").first().screenshot({ path: join(OUT, "battle-rokmora.png"), timeout: 120000 })
    const stillFighting = await page.evaluate(() => window.__gri70Game.scene.getScene("Game").state === "fighting")
    if (captureState.state !== "fighting" || !stillFighting) problems.push(`battle capture: taken in state ${captureState.state}, not while fighting`)
    if (!captureState.rokmora || !(captureState.armored_skeleton || captureState.arthas || captureState.fandral)) problems.push(`battle capture: atlas and legacy units not both on the field ${JSON.stringify(captureState)}`)
    const combat = await page.evaluate(() => {
        const game = window.__gri70Game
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
                    if (!creature.__gri70Boss) (bodies[creature.name] ??= new Set()).add(`${creature.body.width}x${creature.body.height}@${creature.body.offset.x},${creature.body.offset.y}`)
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
    return { units, resources, resourcesAfterRepeats, attacks, capture: { ...captureState, stillFightingAfterCapture: stillFighting }, combat }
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
        // The list now holds every migrated creature of main: the toggle may sit below the fold of the
        // menu, so it is scrolled to and clicked on the input itself.
        if ((await toggle.isChecked()) !== legacyNames.includes(pilot.name)) {
            await toggle.scrollIntoViewIfNeeded()
            await toggle.dispatchEvent("click")
        }
    }
    await Promise.all([page.waitForEvent("load", { timeout: 120000 }), page.getByRole("button", { name: "aplicar e recarregar" }).click()])
    await page.getByRole("button", { name: "Continuar" }).click({ timeout: 180000 })
    await waitGame(page)
}

const readRun = async () => {
    const { characterPortraitPath } = await import("/src/game/creature/visual/CreatureVisualMigration.ts")
    const game = window.__gri70Game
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
        // The portrait CharacterAvatar shows for Rokmora: it follows the same visual choice as the sprite.
        rokmoraPortrait: characterPortraitPath("rokmora"),
        textures: Object.fromEntries(["dranho", "iago", "zombie", "skeleton", "rokmora"].map((name) => {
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
    await page.evaluate(({ players, enemies }) => window.__gri70Roster(players, enemies), { players, enemies })
    await sleep(300)
    await startFight(page)
    const sample = await page.evaluate(async (seconds) => {
        const game = window.__gri70Game
        const scene = game.scene.getScene("Game")
        const roster = [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()]
        // Nobody dies while measuring: the roster stays the reference composition.
        for (const creature of roster) creature.takeDamage = () => 0
        // Rokmora's Archer stars carry a light each, and lights dominate the frame on the headless
        // software renderer (SwiftShader), the same for both visuals. The cost compares the visuals, so
        // the stars are not fired while measuring: the units still walk, attack and animate.
        for (const creature of roster) if (creature.name === "rokmora") creature.fireStarArrow = () => undefined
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
    // A long sample can leave the round still resolving: the debug menu only works back in idle.
    await page.waitForFunction(() => window.__gri70Game.scene.getScene("Game").state === "idle", null, { timeout: 300000 }).catch(() => problems.push(`cost ${pilot.name} (${label}): the round did not go back to idle`))
    await sleep(1500)
    if (sample.measuredFrames < MIN_COST_FRAMES) {
        problems.push(`cost ${pilot.name} (${label}): the longest contiguous reference segment has ${sample.measuredFrames} frames, at least ${MIN_COST_FRAMES} needed (${sample.segments} segments, ${sample.totalFrames} frames)`)
    }
    return {
        condition: `state === "fighting" and the whole roster (${players.join(", ")} vs ${enemies.join(", ")}) alive, Rokmora's stars not fired; metrics over the longest contiguous segment`,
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
        const scene = window.__gri70Game.scene.getScene("Game")
        window.__gri70Roster(["rokmora", "iago", "dranho"], ["skeleton", "zombie"])
        scene.playerTeam.saveCurrentCharacters()
        scene.saveProgress()
    })
    const start = await page.evaluate(readRun)

    // Kept in the evidence as it is measured, so a later failure (the reversal) never loses it.
    const cost = (evidence.cost = {})
    for (const pilot of PILOTS) cost[pilot.name] = { atlas: await measureCost(page, pilot, "atlas") }

    // Reversal: every pilot back to its legacy visual.
    await page.evaluate(() => {
        const scene = window.__gri70Game.scene.getScene("Game")
        window.__gri70Roster(["rokmora", "iago", "dranho"], ["skeleton", "zombie"])
        scene.playerTeam.saveCurrentCharacters()
        scene.saveProgress()
    })
    const beforeSwitch = await page.evaluate(readRun)
    await switchVisuals(page, PILOTS.map((pilot) => pilot.name))
    const asLegacy = await page.evaluate(readRun)
    await page.locator("canvas").first().screenshot({ path: join(OUT, "reversal-legacy.png"), timeout: 120000 })
    for (const pilot of PILOTS) cost[pilot.name].legacy = await measureCost(page, pilot, "legacy")

    await page.evaluate(() => {
        const scene = window.__gri70Game.scene.getScene("Game")
        window.__gri70Roster(["rokmora", "iago", "dranho"], ["skeleton", "zombie"])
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
    // Only Rokmora goes back to his SVG sheet and old portrait; the other migrated creatures keep their atlas.
    if (!/^576x1280$/.test(asLegacy.textures.rokmora ?? "")) problems.push(`reversal: legacy rokmora sheet not loaded ${JSON.stringify(asLegacy.textures)}`)
    if (asLegacy.rokmoraPortrait !== "portraits/rokmora.webp") problems.push(`reversal: legacy Rokmora shows portrait ${asLegacy.rokmoraPortrait}`)
    if (start.rokmoraPortrait !== "portraits/rokmora-rig.webp" || backToAtlas.rokmoraPortrait !== "portraits/rokmora-rig.webp") problems.push(`reversal: atlas Rokmora shows portrait ${start.rokmoraPortrait} / ${backToAtlas.rokmoraPortrait}`)
    for (const name of ["dranho", "iago", "zombie", "skeleton"]) if (asLegacy.textures[name] !== start.textures[name]) problems.push(`reversal: ${name} changed visual with Rokmora (${asLegacy.textures[name]} vs ${start.textures[name]})`)
    if (JSON.stringify(backToAtlas.textures) !== JSON.stringify(start.textures)) problems.push(`reversal: atlas textures not restored ${JSON.stringify(backToAtlas.textures)}`)
    if (backToAtlas.legacyChoice !== null) problems.push("reversal: the legacy choice was not cleared")
    await page.close()
    const summary = (run) => ({ hydrated: run.hydrated, textures: run.textures, rokmoraPortrait: run.rokmoraPortrait, legacyChoice: run.legacyChoice })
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
writeFileSync(join(OUT, "rokmora-check.json"), `${JSON.stringify(evidence, null, 2)}\n`)
log("ok", evidence.ok, "problems", problems.length)
if (problems.length) console.log(problems.join("\n"))
await browser.close()
process.exit(evidence.ok ? 0 : 1)
