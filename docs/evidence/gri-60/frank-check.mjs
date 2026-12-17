// GRI-60 evidence: Frank migrated to his rig atlas (the first character replacing an LPC sheet), in
// /preview and in real fights, next to the creatures already migrated (Dranho, Iago, Zombie,
// Skeleton) and to creatures that keep their legacy visuals.
//
//   GF_URL=http://127.0.0.1:7156/ GF_OUT=<dir> node frank-check.mjs
//
// Adapted from docs/evidence/gri-38/skeleton-check.mjs (left untouched: it documents GRI-38). Runs
// against the Vite dev server of this branch and imports the game registries from it (/src/...).
//
// 1. Preview: /preview/creature-frank (legacy LPC | atlas; the legacy attack cells play the thrust
//    row his class plays) and /preview/creature-pilotos (every rig atlas side by side). Captures,
//    frame stepping, realign and impact, missing-frame check.
// 2. Load: Frank's legacy sheet and atlas N times in a probe scene of the running game.
// 3. Battle (atlas): two Franks with migrated and legacy creatures. Texture, initial frame, size,
//    origin, body, depth, animations, repeats, a controlled attack of each variant, and the Life
//    Drain in the fight: only the observed Frank's hits count, one basic hit per attack; on the
//    third the target loses health, Frank (with health missing) is healed, and the real hit FX
//    (an active object on the target) and the damage number appear, all on the impact frame. The
//    capture life-drain.png is rendered from that state before the simulation resumes.
// 4. Battle cost: 6 Franks with the atlas and with the legacy sheet (debug menu switch).
// 5. Reversal: the debug menu switches Frank to his legacy sheet and back; the saved run
//    (localStorage run keys) and the hydrated run (floor, gold, lives, team) must not change, and
//    the other migrated creatures keep their atlas.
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

/** Every creature that plays a rig atlas after GRI-60 (the pilots view and the shared-resource checks use them all). */
const MIGRATED = [
    { name: "dranho", kind: "character", legacy: { path: "spritesheets/characters/dranho.svg", layout: "svg" } },
    { name: "iago", kind: "character", legacy: { path: "spritesheets/characters/iago.svg", layout: "svg" } },
    { name: "zombie", kind: "monster", legacy: { path: "spritesheets/monsters/zombie.png", layout: "lpc" } },
    { name: "skeleton", kind: "monster", legacy: { path: "spritesheets/monsters/skeleton.png", layout: "lpc" } },
    { name: "frank", kind: "character", legacy: { path: "spritesheets/characters/frank.png", layout: "lpc" } },
]
/** The creature this change migrates. */
const FRANK = MIGRATED.find((creature) => creature.name === "frank")
const PILOTS = [FRANK]
/** Row the legacy class plays in both attacks (FrankAttack.ts): first frame of the up row. */
const FRANK_ATTACK_START = 52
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
    // The first navigation waits for Vite to optimize the dependencies of a cold dev server.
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
        Object.defineProperty(window, "__gri60Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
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
    await page.waitForFunction(() => window.__gri60Game?.scene?.getScene("Game")?.sys?.isActive(), null, { timeout: 60000 })
    await sleep(1500)
}

// ---------------------------------------------------------------------------------------------
// 1. Preview
// ---------------------------------------------------------------------------------------------
async function previewChecks() {
    const page = await openPage(previewContext)
    const result = {}
    const activeScene = () => page.waitForFunction(() => window.__gri60Game?.scene?.getScenes(true)?.[0]?.sys?.isActive(), null, { timeout: 120000 })
    const sprites = () =>
        page.evaluate(() => {
            const scene = window.__gri60Game.scene.getScenes(true)[0]
            return scene.children.list
                .filter((object) => object.type === "Sprite")
                .map((sprite) => ({
                    texture: sprite.texture.key,
                    key: sprite.anims.currentAnim?.key,
                    frame: sprite.anims.currentFrame?.index,
                    total: sprite.anims.getTotalFrames(),
                    paused: sprite.anims.isPaused,
                    first: sprite.anims.currentAnim?.frames[0]?.textureFrame,
                    allPresent: !!sprite.anims.currentAnim && sprite.anims.currentAnim.frames.every((frame) => sprite.texture.has(frame.textureFrame)),
                }))
        })
    const impactLabels = () =>
        page.evaluate(() => {
            const scene = window.__gri60Game.scene.getScenes(true)[0]
            return scene.children.list.filter((object) => object.type === "Text" && / impacto$/.test(object.text)).length
        })

    for (const view of [...PILOTS.map((pilot) => pilot.name), "pilotos"]) {
        log("preview", view)
        await page.goto(new globalThis.URL(`/preview/creature-${view}`, URL).href)
        await activeScene()
        await sleep(1200)
        const shots = []
        // Five atlases side by side at 4x are too heavy for the software renderer: the pilots view stops at 2x.
        for (const zoom of view === "pilotos" ? ["1x (escala real)", "2x"] : ["1x (escala real)", "2x", "4x"]) {
            log("preview", view, zoom)
            await page.getByRole("button", { name: zoom, exact: true }).click({ timeout: 180000 })
            await activeScene()
            await sleep(1000)
            const file = `preview-${view}-${zoom.split(" ")[0]}.png`
            await page.locator("canvas").first().screenshot({ path: join(OUT, file), timeout: 120000 })
            shots.push(file)
        }
        await page.getByRole("button", { name: "2x", exact: true }).click({ timeout: 180000 })
        await activeScene()
        await sleep(600)
        const all = await sprites()
        const legacy = all.filter((sprite) => sprite.texture.includes("preview-compare-legacy-"))
        const atlas = all.filter((sprite) => sprite.texture.includes("preview-compare-atlas-"))
        for (const sprite of all) if (!sprite.allPresent) problems.push(`preview ${view}: ${sprite.key} has missing frames`)
        // The legacy attack cells play the row the class plays (thrust row) in every direction.
        const directions = ["up", "left", "down", "right"]
        const legacyAttackRows = legacy
            .filter((sprite) => /-attacking[12]-/.test(sprite.key ?? ""))
            .map((sprite) => ({ key: sprite.key, first: Number(sprite.first), expected: FRANK_ATTACK_START + 13 * directions.indexOf(sprite.key.split("-").at(-1)) }))
        for (const row of legacyAttackRows) if (row.first !== row.expected) problems.push(`preview ${view}: legacy ${row.key} starts on frame ${row.first}, the class plays ${row.expected}`)
        if (view !== "pilotos" && legacyAttackRows.length !== 8) problems.push(`preview ${view}: ${legacyAttackRows.length} legacy attack cells`)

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

        const expectedAtlas = view === "pilotos" ? MIGRATED.length * 20 : 20
        // LPC sheets have no casting row: 4 actions x 4 directions on the legacy side.
        const expectedLegacy = view === "pilotos" ? 0 : 16
        if (atlas.length !== expectedAtlas || legacy.length !== expectedLegacy) problems.push(`preview ${view}: expected ${expectedLegacy} legacy + ${expectedAtlas} atlas animations, got ${legacy.length} + ${atlas.length}`)
        result[view] = { shots, animations: { legacy: legacy.length, atlas: atlas.length }, legacyAttackRows, stepped, attackSpritesOnImpact: `${onImpact}/${attackSprites}` }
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
            const game = window.__gri60Game
            const loadOnce = (pilot, kind, run) =>
                new Promise((resolve) => {
                    const probe = `gri60-probe-${pilot.name}-${kind}-${run}`
                    const scene = game.scene.add(probe, {}, true)
                    // Same loader path as the Preloader: the definitions use paths relative to /assets.
                    scene.load.setPath("assets")
                    const bust = `gri60probe=${run}-${Date.now()}`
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
        window.__gri60Roster = (players, enemies) => {
            const scene = window.__gri60Game.scene.getScene("Game")
            for (const creature of [...scene.playerTeam.getChildren()]) {
                scene.playerTeam.remove(creature, true, true)
            }
            for (const creature of [...scene.enemyTeam.getChildren()]) scene.enemyTeam.remove(creature, true, true)
            const width = scene.scale.width
            const height = scene.scale.height
            const copies = {}
            players.forEach((name, index) => {
                const character = CharacterRegistry.create(name, scene, `gri60-${name}-${index}`)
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
    const game = window.__gri60Game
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
        .waitForFunction(() => window.__gri60Game.scene.getScene("Game").state === "fighting", null, { timeout: 5000 })
        .then(() => true)
        .catch(() => false)
    if (!started) await page.evaluate(() => window.__gri60Game.scene.getScene("Game").requestStartRound())
    await page.waitForFunction(() => window.__gri60Game.scene.getScene("Game").state === "fighting", null, { timeout: 60000 })
}

async function battleChecks() {
    log("battle")
    const page = await openPage()
    await startNewRun(page)
    await installRoster(page)
    // Frank (two copies) with the other migrated creatures and with legacy ones.
    const players = ["frank", "frank", "dranho", "iago", "arthas", "fandral"]
    const enemies = ["skeleton", "skeleton", "zombie", "armored_skeleton", "skeleton_necromancer"]
    await page.evaluate(({ players, enemies }) => window.__gri60Roster(players, enemies), { players, enemies })
    await sleep(500)
    log("battle", "units")
    const units = await page.evaluate(describeUnits)

    const resources = await page.evaluate((names) => {
        const game = window.__gri60Game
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
    await page.evaluate(({ players, enemies }) => window.__gri60Roster([...players, "frank", "iago", "dranho"], [...enemies, "skeleton", "zombie"]), { players, enemies })
    const resourcesAfterRepeats = await page.evaluate((names) => {
        const game = window.__gri60Game
        return Object.fromEntries(names.map((name) => [name, { textures: game.textures.getTextureKeys().filter((key) => key === name || key.startsWith(`${name}-`)).length, animations: game.anims.anims.keys().filter((key) => key.startsWith(`${name}-`)).length }]))
    }, MIGRATED.map((pilot) => pilot.name))
    for (const pilot of MIGRATED) {
        if (resources[pilot.name].textures !== 1) problems.push(`battle: ${pilot.name} uses ${resources[pilot.name].textures} textures`)
        if (resources[pilot.name].animations !== 20) problems.push(`battle: ${pilot.name} has ${resources[pilot.name].animations} animation definitions (expected 5 actions x 4 directions)`)
        if (JSON.stringify(resourcesAfterRepeats[pilot.name]) !== JSON.stringify({ textures: resources[pilot.name].textures, animations: resources[pilot.name].animations })) problems.push(`battle: repeating ${pilot.name} added resources`)
    }
    await page.evaluate(({ players, enemies }) => window.__gri60Roster(players, enemies), { players, enemies })

    // Controlled attacks: both variants of Frank (and of the skeleton against him) through the game's own attack path.
    log("battle", "attacks")
    const attacks = await page.evaluate(() => {
        const game = window.__gri60Game
        const scene = game.scene.getScene("Game")
        const frank = scene.playerTeam.getChildren().find((creature) => creature.name === "frank")
        const skeleton = scene.enemyTeam.getChildren().find((creature) => creature.name === "skeleton")
        const results = []
        game.loop.sleep()
        let time = performance.now()
        try {
            for (const [attacker, target] of [[frank, skeleton], [skeleton, frank]]) {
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

    // The round starts here: the Life Drain is measured in it, then the fight runs on its own.
    log("battle", "fight")
    await startFight(page)

    // Life Drain, in the fight: Frank is placed next to a skeleton with health missing and attacks it
    // three times through the game's attack path. The third hit must drain: the target loses health,
    // Frank gains health, and the drain's hit FX and damage number appear on the target, all on the
    // impact frame. Nothing new is created.
    log("battle", "life drain")
    const lifeDrain = await page.evaluate(() => {
        const game = window.__gri60Game
        const scene = game.scene.getScene("Game")
        const frank = scene.playerTeam.getChildren().find((creature) => creature.name === "frank" && creature.active)
        const target = scene.enemyTeam.getChildren().find((creature) => creature.name === "skeleton" && creature.active)
        const resources = () => ({
            textures: game.textures.getTextureKeys().filter((key) => key === "frank" || key.startsWith("frank-")).length,
            animations: game.anims.anims.keys().filter((key) => key.startsWith("frank-")).length,
        })
        // Damage numbers are pooled containers (`DamageNumbers.ts`) with the value on their `front` layer.
        const numbersShowing = (value) =>
            scene.children.list
                .filter((object) => object.type === "Container" && object.visible && object.front && object.front.text === String(Math.round(value)))
                .map((container) => ({ text: container.front.text, x: Math.round(container.x), y: Math.round(container.y) }))
        const before = resources()
        // In range: one grid cell below the skeleton, facing it.
        frank.body.reset(target.x, target.y + 64)
        frank.health = Math.round(frank.maxHealth / 2)
        frank.hud?.showHealth()
        const events = []
        const takeDamage = target.takeDamage
        const heal = frank.heal
        const onHitFx = scene.onHitFx
        // Only Frank's own hits are recorded: the other fighters keep hitting the skeleton normally.
        // FX objects created on the target during one of his takeDamage calls belong to that hit.
        let frankHitFx = null
        let drainFx = null
        target.takeDamage = function (value, attacker, type, crit, ability, source, ...rest) {
            if (attacker !== frank) return takeDamage.call(this, value, attacker, type, crit, ability, source, ...rest)
            const healthBefore = target.health
            const fxBefore = events.filter((event) => event.kind === "fx").length
            frankHitFx = []
            let dealt
            try {
                dealt = takeDamage.call(this, value, attacker, type, crit, ability, source, ...rest)
            } finally {
                // The Life Drain's own FX instance is kept for the capture; later hits cannot replace it.
                if (source === frank.abilityName) drainFx = frankHitFx.find((fx) => fx) ?? null
                frankHitFx = null
            }
            const numbers = numbersShowing(dealt)
            events.push({
                kind: "damage",
                source: source ?? null,
                type,
                frame: frank.anims.currentFrame?.index,
                key: frank.anims.currentAnim?.key,
                state: scene.state,
                healthBefore: Math.round(healthBefore),
                healthAfter: Math.round(target.health),
                fx: events.filter((event) => event.kind === "fx").slice(fxBefore),
                numbers,
                target: { x: Math.round(target.x), y: Math.round(target.y) },
            })
            return dealt
        }
        // The real call runs first: the record describes the FX object it created on the target.
        const describeFx = (fx) =>
            fx ? { created: true, kind: fx.constructor?.name, active: fx.active, visible: fx.visible, x: Math.round(fx.x), y: Math.round(fx.y), texture: fx.texture?.key, frame: fx.anims?.currentFrame?.index ?? null } : { created: false }
        scene.onHitFx = function (type, x, y, owner, ...rest) {
            const fx = onHitFx.call(this, type, x, y, owner, ...rest)
            if (owner === target) {
                if (frankHitFx) frankHitFx.push(fx ?? null)
                events.push({ kind: "fx", type, frame: frank.anims.currentFrame?.index, object: describeFx(fx) })
            }
            return fx
        }
        frank.heal = function (value, options, ...rest) {
            const healthBefore = frank.health
            const result = heal.call(this, value, options, ...rest)
            events.push({ kind: "heal", source: options?.source ?? null, frame: frank.anims.currentFrame?.index, state: scene.state, healthBefore: Math.round(healthBefore), healthAfter: Math.round(frank.health) })
            return result
        }
        frank.attacksCount = 0
        const attacks = []
        let capture = null
        game.loop.sleep()
        let time = performance.now()
        try {
            for (let attack = 1; attack <= 3; attack++) {
                const from = events.length
                frank.target = target
                frank.attacking = false
                frank.startAttack()
                const animation = frank.anims.currentAnim?.key
                let elapsed = 0
                // The third attack stops right after the drain, so the capture shows its impact frame.
                const drained = () => attack === 3 && events.slice(from).some((event) => event.kind === "heal")
                while (frank.attacking && elapsed < 10000 && !drained()) {
                    time += 1000 / 60
                    elapsed += 1000 / 60
                    game.headlessStep(time, 1000 / 60)
                }
                const variant = animation?.split("-")[1]
                attacks.push({
                    attack,
                    animation,
                    impactFrame: variant ? frank.getAttackAnimationImpactFrame(variant) : null,
                    inRange: frank.isInAttackRange(),
                    events: events.slice(from).filter((event) => event.kind !== "fx"),
                })
            }
            // A headless step does not draw: render this exact state (the impact frame, the drain FX
            // just created) without advancing the simulation; the loop stays asleep for the capture.
            const renderer = game.renderer
            renderer.preRender()
            game.scene.render(renderer)
            renderer.postRender()
            capture = { frankFrame: frank.anims.currentFrame?.index, frankAnimation: frank.anims.currentAnim?.key, fx: describeFx(drainFx), target: { x: Math.round(target.x), y: Math.round(target.y) } }
        } catch (error) {
            game.loop.wake()
            throw error
        } finally {
            target.takeDamage = takeDamage
            frank.heal = heal
            scene.onHitFx = onHitFx
        }
        return { before, after: resources(), abilityName: frank.abilityName, maxHealth: Math.round(frank.maxHealth), targetAlive: target.active, attacks, capture }
    })
    // Captured before the simulation resumes: the rendered frame is the drain's impact frame.
    await page.locator("canvas").first().screenshot({ path: join(OUT, "life-drain.png"), timeout: 120000 })
    await page.evaluate(() => window.__gri60Game.loop.wake())
    {
        const drains = (attack) => attack.events.filter((event) => event.source === lifeDrain.abilityName)
        const basicHits = (attack) => attack.events.filter((event) => event.kind === "damage" && event.source !== lifeDrain.abilityName)
        for (const attack of lifeDrain.attacks) {
            const expected = attack.attack === 3 ? 2 : 0
            if (drains(attack).length !== expected) problems.push(`life drain: attack ${attack.attack} has ${drains(attack).length} drain events, expected ${expected}`)
            if (basicHits(attack).length !== 1) problems.push(`life drain: attack ${attack.attack} has ${basicHits(attack).length} basic hits of the observed Frank, expected 1`)
            for (const event of attack.events) {
                if (event.frame !== attack.impactFrame) problems.push(`life drain: attack ${attack.attack} ${event.kind} on frame ${event.frame}, impact ${attack.impactFrame}`)
                if (event.state !== "fighting") problems.push(`life drain: attack ${attack.attack} ${event.kind} in state ${event.state}`)
            }
        }
        const third = lifeDrain.attacks.find((attack) => attack.attack === 3)
        const [damage, heal] = third ? drains(third) : []
        if (!damage || damage.kind !== "damage" || !heal || heal.kind !== "heal") problems.push(`life drain: third attack drains ${JSON.stringify(third && drains(third))}`)
        else {
            if (!(damage.healthAfter < damage.healthBefore)) problems.push(`life drain: the target did not lose health (${damage.healthBefore} -> ${damage.healthAfter})`)
            if (!(heal.healthAfter > heal.healthBefore)) problems.push(`life drain: Frank was not healed (${heal.healthBefore} -> ${heal.healthAfter})`)
            const onTarget = (object) => object.created && object.active && object.visible && Math.abs(object.x - damage.target.x) <= 1 && Math.abs(object.y - damage.target.y) <= 1
            if (!damage.fx.some((fx) => fx.type === damage.type && fx.frame === third.impactFrame && onTarget(fx.object))) problems.push(`life drain: the drain created no active FX on the target at the impact ${JSON.stringify(damage.fx)}`)
            if (!damage.numbers.some((number) => Math.abs(number.x - damage.target.x) <= 48 && Math.abs(number.y - damage.target.y) <= 64)) problems.push(`life drain: no damage number on the target ${JSON.stringify(damage.numbers)}`)
            const shot = lifeDrain.capture
            if (!shot || shot.frankFrame !== third.impactFrame) problems.push(`life drain: the capture shows frame ${shot?.frankFrame}, not the impact ${third.impactFrame}`)
            if (!shot || !onTarget(shot.fx)) problems.push(`life drain: the drain FX is not on screen at the capture ${JSON.stringify(shot?.fx)}`)
        }
        if (JSON.stringify(lifeDrain.before) !== JSON.stringify(lifeDrain.after)) problems.push(`life drain: resources changed ${JSON.stringify(lifeDrain.before)} -> ${JSON.stringify(lifeDrain.after)}`)
    }

    // Combat capture: a real frame while the round is still being fought, with atlas and legacy units on the field.
    await sleep(2500)
    const captureState = await page.evaluate(() => {
        const scene = window.__gri60Game.scene.getScene("Game")
        const alive = (name) => [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()].filter((creature) => creature.active && creature.name === name).length
        return { state: scene.state, frank: alive("frank"), skeleton: alive("skeleton"), zombie: alive("zombie"), iago: alive("iago"), armored_skeleton: alive("armored_skeleton"), arthas: alive("arthas") }
    })
    await page.locator("canvas").first().screenshot({ path: join(OUT, "battle-frank.png"), timeout: 120000 })
    const stillFighting = await page.evaluate(() => window.__gri60Game.scene.getScene("Game").state === "fighting")
    if (captureState.state !== "fighting" || !stillFighting) problems.push(`battle capture: taken in state ${captureState.state}, not while fighting`)
    if (!captureState.frank || !(captureState.armored_skeleton || captureState.arthas)) problems.push(`battle capture: atlas and legacy units not both on the field ${JSON.stringify(captureState)}`)
    const combat = await page.evaluate(() => {
        const game = window.__gri60Game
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
                    if (!creature.__gri60Boss) (bodies[creature.name] ??= new Set()).add(`${creature.body.width}x${creature.body.height}@${creature.body.offset.x},${creature.body.offset.y}`)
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
    return { units, resources, resourcesAfterRepeats, attacks, lifeDrain, capture: { ...captureState, stillFightingAfterCapture: stillFighting }, combat }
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
    const game = window.__gri60Game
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
        textures: Object.fromEntries(["dranho", "iago", "zombie", "skeleton", "frank"].map((name) => {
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
    await page.evaluate(({ players, enemies }) => window.__gri60Roster(players, enemies), { players, enemies })
    await sleep(300)
    await startFight(page)
    const sample = await page.evaluate(async (seconds) => {
        const game = window.__gri60Game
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
    await page.waitForFunction(() => window.__gri60Game.scene.getScene("Game").state === "idle", null, { timeout: 60000 }).catch(() => undefined)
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
        const scene = window.__gri60Game.scene.getScene("Game")
        window.__gri60Roster(["frank", "iago", "dranho"], ["skeleton", "zombie"])
        scene.playerTeam.saveCurrentCharacters()
        scene.saveProgress()
    })
    const start = await page.evaluate(readRun)

    const cost = {}
    for (const pilot of PILOTS) cost[pilot.name] = { atlas: await measureCost(page, pilot, "atlas") }

    // Reversal: every pilot back to its legacy visual.
    await page.evaluate(() => {
        const scene = window.__gri60Game.scene.getScene("Game")
        window.__gri60Roster(["frank", "iago", "dranho"], ["skeleton", "zombie"])
        scene.playerTeam.saveCurrentCharacters()
        scene.saveProgress()
    })
    const beforeSwitch = await page.evaluate(readRun)
    await switchVisuals(page, PILOTS.map((pilot) => pilot.name))
    const asLegacy = await page.evaluate(readRun)
    await page.locator("canvas").first().screenshot({ path: join(OUT, "reversal-legacy.png"), timeout: 120000 })
    for (const pilot of PILOTS) cost[pilot.name].legacy = await measureCost(page, pilot, "legacy")

    await page.evaluate(() => {
        const scene = window.__gri60Game.scene.getScene("Game")
        window.__gri60Roster(["frank", "iago", "dranho"], ["skeleton", "zombie"])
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
    // Only Frank goes back to his LPC sheet; the other migrated creatures keep their atlas.
    if (!/^832x/.test(asLegacy.textures.frank ?? "")) problems.push(`reversal: legacy Frank sheet not loaded ${JSON.stringify(asLegacy.textures)}`)
    for (const name of ["dranho", "iago", "zombie", "skeleton"]) if (asLegacy.textures[name] !== start.textures[name]) problems.push(`reversal: ${name} changed visual with Frank (${asLegacy.textures[name]} vs ${start.textures[name]})`)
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
writeFileSync(join(OUT, "frank-check.json"), `${JSON.stringify(evidence, null, 2)}\n`)
log("ok", evidence.ok, "problems", problems.length)
if (problems.length) console.log(problems.join("\n"))
await browser.close()
process.exit(evidence.ok ? 0 : 1)
