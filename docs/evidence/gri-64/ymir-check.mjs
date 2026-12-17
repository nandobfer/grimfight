// GRI-64 evidence: Ymir migrated to his rig atlas (the first character replacing an LPC sheet), in
// /preview and in real fights, next to the creatures already migrated (Dranho, Iago, Zombie,
// Skeleton) and to creatures that keep their legacy visuals; and his rig portrait in the UI.
//
//   GF_URL=http://127.0.0.1:7164/ GF_OUT=<dir> node ymir-check.mjs
//
// Adapted from docs/evidence/gri-38/skeleton-check.mjs and docs/evidence/gri-87/portraits-check.mjs
// (left untouched: they document their own tasks). The atlas is `characters/ymir-rig.{png,json}`:
// `characters/ymir.png` is the LPC sheet, kept for the reversal. Runs against the Vite dev server of this branch
// and imports the game registries from it (/src/...).
//
// 1. Preview: /preview/creature-ymir (legacy LPC | atlas) and /preview/creature-pilotos (every
//    rig atlas side by side). Captures, frame stepping, realign and impact, missing-frame check.
// 2. Load: Ymir's legacy sheet and atlas N times in a probe scene of the running game.
// 3. Battle (atlas): Ymir with migrated and legacy creatures. Texture, initial frame, size,
//    origin, body, depth, animations, repeats, a controlled attack of each variant, and the Freezing
//    Nova: the ring from his position while he channels, the enemies it freezes, the shield FX on him.
// 4. Battle cost: 6 Ymirs with the atlas and with the legacy sheet (debug menu switch).
// 5. Reversal: the debug menu switches Ymir to his legacy sheet and back; the saved run and the
//    hydrated run must not change, and the other migrated creatures keep their atlas.
// 6. Portraits: the rig portrait in the trait tooltip (30 px), the shop/HUD and the record history
//    (round 48 px avatars), and the legacy portrait after the switch.
import { chromium } from "playwright"
import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import os from "node:os"

const URL = process.env.GF_URL ?? "http://127.0.0.1:7164/"
const OUT = process.env.GF_OUT ?? dirname(fileURLToPath(import.meta.url))
const LOAD_RUNS = Number(process.env.GF_LOAD_RUNS ?? 7)
const COST_SECONDS = Number(process.env.GF_COST_SECONDS || 20)
const COPIES = Number(process.env.GF_COPIES ?? 6)
/** Minimum frames of one contiguous reference segment for a cost sample to count. */
const MIN_COST_FRAMES = Number(process.env.GF_MIN_COST_FRAMES ?? 60)
/** Arcade body of every creature at base scale: the full 64x64 frame, no offset. */
const EXPECTED_BODY = "64x64@0,0"
mkdirSync(OUT, { recursive: true })

/** Every creature that plays a rig atlas after GRI-64 (the pilots view and the shared-resource checks use them all). */
const MIGRATED = [
    { name: "dranho", kind: "character", legacy: { path: "spritesheets/characters/dranho.svg", layout: "svg" } },
    { name: "iago", kind: "character", legacy: { path: "spritesheets/characters/iago.svg", layout: "svg" } },
    { name: "zombie", kind: "monster", legacy: { path: "spritesheets/monsters/zombie.png", layout: "lpc" } },
    { name: "skeleton", kind: "monster", legacy: { path: "spritesheets/monsters/skeleton.png", layout: "lpc" } },
    { name: "demonic", kind: "monster", legacy: { path: "spritesheets/monsters/demonic.png", layout: "lpc" } },
    ...["arthas", "lalatina", "mordred", "maximus", "dracula", "megumin", "zairon"].map((name) => ({
        name,
        kind: "character",
        legacy: { path: `spritesheets/characters/${name}.png`, layout: "lpc" },
    })),
    { name: "ymir", kind: "character", legacy: { path: "spritesheets/characters/ymir.png", layout: "lpc" } },
]
/** The creature this change migrates. */
const YMIR = MIGRATED.find((creature) => creature.name === "ymir")
const PILOTS = [YMIR]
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
const previewContext = await browser.newContext({ viewport: { width: 2400, height: 1100 } })

async function openPage(target = context) {
    const page = await target.newPage()
    // A cold dev server on a loaded machine can take longer than the default 30 s to serve the game.
    page.setDefaultNavigationTimeout(180000)
    // Same reason for clicks on a page that renders at about one frame per second.
    page.setDefaultTimeout(120000)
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
        Object.defineProperty(window, "__gri64Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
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
    await page.waitForFunction(() => window.__gri64Game?.scene?.getScene("Game")?.sys?.isActive(), null, { timeout: 60000 })
    await sleep(1500)
}

// ---------------------------------------------------------------------------------------------
// 1. Preview
// ---------------------------------------------------------------------------------------------
async function previewChecks() {
    const page = await openPage(previewContext)
    const result = {}
    const activeScene = () => page.waitForFunction(() => window.__gri64Game?.scene?.getScenes(true)?.[0]?.sys?.isActive(), null, { timeout: 120000 })
    const sprites = () =>
        page.evaluate(() => {
            const scene = window.__gri64Game.scene.getScenes(true)[0]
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
            const scene = window.__gri64Game.scene.getScenes(true)[0]
            return scene.children.list.filter((object) => object.type === "Text" && / impacto$/.test(object.text)).length
        })
    const missingLabels = () =>
        page.evaluate(() => {
            const scene = window.__gri64Game.scene.getScenes(true)[0]
            return scene.children.list.filter((object) => object.type === "Text" && /sem\s+anima/.test(object.text)).length
        })

    for (const view of [...PILOTS.map((pilot) => pilot.name), "pilotos"]) {
        log("preview", view)
        await page.goto(new globalThis.URL(`/preview/creature-${view}`, URL).href)
        await activeScene()
        await sleep(1200)
        const shots = []
        for (const zoom of ["1x (escala real)", "2x"]) {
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
        const missing = await missingLabels()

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

        // The pilots view shows every atlas of the preview manifest (the base may add more than this
        // branch knows), so its count comes from the creatures it actually shows: 20 per creature.
        const atlasCreatures = new Set(atlas.map((sprite) => sprite.texture.replace("preview-compare-atlas-", "")))
        const expectedAtlas = view === "pilotos" ? atlasCreatures.size * 20 : 20
        // LPC sheets have no casting row: 4 actions x 4 directions on the legacy side, and the 4 casting cells say "sem animação".
        const expectedLegacy = view === "pilotos" ? 0 : 16
        if (atlas.length !== expectedAtlas || legacy.length !== expectedLegacy) problems.push(`preview ${view}: expected ${expectedLegacy} legacy + ${expectedAtlas} atlas animations, got ${legacy.length} + ${atlas.length}`)
        if (view !== "pilotos" && missing < 4) problems.push(`preview ${view}: ${missing} "sem animação" labels, expected one per legacy casting cell`)
        if (view === "pilotos") {
            for (const creature of MIGRATED) if (!atlasCreatures.has(creature.name)) problems.push(`preview pilotos: ${creature.name} missing`)
            for (const creature of atlasCreatures) {
                const count = atlas.filter((sprite) => sprite.texture === `preview-compare-atlas-${creature}`).length
                if (count !== 20) problems.push(`preview pilotos: ${creature} shows ${count} animations, expected 5 actions x 4 directions`)
            }
            // Ymir exactly once: one sprite per action and direction.
            const ymirKeys = atlas.filter((sprite) => sprite.texture === "preview-compare-atlas-ymir").map((sprite) => sprite.key).sort()
            const expectedKeys = ["idle", "walking", "attacking1", "attacking2", "casting"].flatMap((action) => ["up", "left", "down", "right"].map((direction) => `${action}-${direction}`)).sort()
            if (ymirKeys.length !== 20 || new Set(ymirKeys.map((key) => key?.split("-").slice(-2).join("-"))).size !== 20 || !expectedKeys.every((key) => ymirKeys.some((ymirKey) => ymirKey?.endsWith(`-${key}`))))
                problems.push(`preview pilotos: Ymir not shown once per action and direction ${JSON.stringify(ymirKeys)}`)
        }
        result[view] = { shots, animations: { legacy: legacy.length, atlas: atlas.length }, ...(view === "pilotos" ? { atlasCreatures: [...atlasCreatures].sort() } : {}), missingCastingLabels: missing, stepped, attackSpritesOnImpact: `${onImpact}/${attackSprites}` }
    }
    await page.close()
    return result
}

// ---------------------------------------------------------------------------------------------
// 2. Load time and texture page per visual
// ---------------------------------------------------------------------------------------------
/**
 * Each sample runs the game's own visual definition (`migratedCreatureVisual`, atlas or legacy):
 * its `preload` issues every loader call the game makes. Keys get a probe prefix and URLs a
 * cache-busting query, so every run downloads again and never touches the game's textures. A sample
 * ends on the loader `complete` and only counts when the creature could animate.
 */
async function loadChecks() {
    log("load")
    const page = await openPage()
    await startNewRun(page)
    const result = await page.evaluate(
        async ({ pilots, runs }) => {
            const { migratedCreatureVisual } = await import("/src/game/creature/visual/migratedCreatureVisual.ts")
            const game = window.__gri64Game
            const loadOnce = (pilot, kind, run) =>
                new Promise((resolve) => {
                    const probe = `gri64-probe-${pilot.name}-${kind}-${run}`
                    const scene = game.scene.add(probe, {}, true)
                    scene.load.setPath("assets")
                    const bust = `gri62probe=${run}-${Date.now()}`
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
                                for (const arg of rest) if (typeof arg === "string") urls.push(arg.split("?")[0])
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
                    rows.push({ creature: pilot.name, visual: kind, layout: kind === "legacy" ? pilot.legacy.layout : "atlas", loaderCalls: last.calls, urls: [...new Set(last.urls)], samples, notReady, page: last.page })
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
        if (row.visual === "atlas" && !row.urls.includes("spritesheets/characters/ymir-rig.png")) problems.push(`load ${row.creature} atlas: loaded ${row.urls}`)
        if (row.visual === "legacy" && !row.urls.includes("spritesheets/characters/ymir.png")) problems.push(`load ${row.creature} legacy: loaded ${row.urls}`)
    }
    return result.map((row) => ({
        ...row,
        samples: row.samples.map((value) => round(value, 1)),
        medianMs: round(median(row.samples), 1),
        rgbaBytes: row.page ? row.page.width * row.page.height * 4 : null,
    }))
}

// ---------------------------------------------------------------------------------------------
// 3. Battle with migrated and legacy creatures (atlas)
// ---------------------------------------------------------------------------------------------
/** Installs in the page a helper that builds a fixed roster from the game registries. */
async function installRoster(page) {
    await page.evaluate(async () => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        window.__gri64Roster = (players, enemies) => {
            const scene = window.__gri64Game.scene.getScene("Game")
            for (const creature of [...scene.playerTeam.getChildren()]) scene.playerTeam.remove(creature, true, true)
            for (const creature of [...scene.enemyTeam.getChildren()]) scene.enemyTeam.remove(creature, true, true)
            const width = scene.scale.width
            const height = scene.scale.height
            const copies = {}
            players.forEach((name, index) => {
                const character = CharacterRegistry.create(name, scene, `gri64-${name}-${index}`)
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
    const game = window.__gri64Game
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
        .waitForFunction(() => window.__gri64Game.scene.getScene("Game").state === "fighting", null, { timeout: 5000 })
        .then(() => true)
        .catch(() => false)
    if (!started) await page.evaluate(() => window.__gri64Game.scene.getScene("Game").requestStartRound())
    await page.waitForFunction(() => window.__gri64Game.scene.getScene("Game").state === "fighting", null, { timeout: 60000 })
}

async function battleChecks() {
    log("battle")
    const page = await openPage()
    await startNewRun(page)
    await installRoster(page)
    // Ymir and the creatures migrated before him, with legacy ones (characters and LPC monsters).
    const players = ["ymir", "dranho", "iago", "arthas", "fandral"]
    const enemies = ["skeleton", "skeleton", "zombie", "armored_skeleton", "slime"]
    await page.evaluate(({ players, enemies }) => window.__gri64Roster(players, enemies), { players, enemies })
    await sleep(500)
    log("battle", "units")
    const units = await page.evaluate(describeUnits)

    const resourcesOf = (names) =>
        page.evaluate((names) => {
            const game = window.__gri64Game
            return Object.fromEntries(
                names.map((name) => {
                    const texture = game.textures.get(name)
                    const source = texture?.source?.[0]
                    return [name, { textures: game.textures.getTextureKeys().filter((key) => key === name || key.startsWith(`${name}-`)).length, page: source ? `${source.width}x${source.height}` : null, animations: game.anims.anims.keys().filter((key) => key.startsWith(`${name}-`)).length }]
                })
            )
        }, names)
    // Migrated creatures that take part in this fight (the others build no animation until one is created).
    const fighting = MIGRATED.filter((pilot) => [...players, ...enemies, "ymir", "iago", "dranho", "skeleton", "zombie"].includes(pilot.name))
    const resources = await resourcesOf(fighting.map((pilot) => pilot.name))

    // More copies of every migrated creature must not add textures or animation definitions.
    log("battle", "repeats")
    await page.evaluate(({ players, enemies }) => window.__gri64Roster([...players, "ymir", "ymir", "iago", "dranho"], [...enemies, "skeleton", "zombie"]), { players, enemies })
    const resourcesAfterRepeats = await resourcesOf(fighting.map((pilot) => pilot.name))
    for (const pilot of fighting) {
        if (resources[pilot.name].textures !== 1) problems.push(`battle: ${pilot.name} uses ${resources[pilot.name].textures} textures`)
        if (resources[pilot.name].animations !== 20) problems.push(`battle: ${pilot.name} has ${resources[pilot.name].animations} animation definitions (expected 5 actions x 4 directions)`)
        if (JSON.stringify(resourcesAfterRepeats[pilot.name]) !== JSON.stringify(resources[pilot.name])) problems.push(`battle: repeating ${pilot.name} added resources`)
    }
    await page.evaluate(({ players, enemies }) => window.__gri64Roster(players, enemies), { players, enemies })

    // Controlled attacks: both variants of Ymir (and of a skeleton against him) through the game's own attack path.
    log("battle", "attacks")
    const attacks = await page.evaluate(() => {
        const game = window.__gri64Game
        const scene = game.scene.getScene("Game")
        const ymir = scene.playerTeam.getChildren().find((creature) => creature.name === "ymir")
        const skeleton = scene.enemyTeam.getChildren().find((creature) => creature.name === "skeleton")
        const results = []
        game.loop.sleep()
        let time = performance.now()
        try {
            for (const [attacker, target] of [[ymir, skeleton], [skeleton, ymir]]) {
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

    // Freezing Nova: the ring expands from Ymir's position while he channels, freezes the enemies it
    // reaches (and only them), then the shield FX appears on him and he gains a shield. Cast during
    // a real round (no shield is granted between rounds) and on real frames: tweens do not advance in
    // a headless step.
    log("battle", "freezing nova")
    await page.evaluate(({ players, enemies }) => window.__gri64Roster(players, enemies), { players, enemies })
    await startFight(page)
    const freezingNova = await page.evaluate(async () => {
        const game = window.__gri64Game
        const scene = game.scene.getScene("Game")
        const ymir = scene.playerTeam.getChildren().find((creature) => creature.name === "ymir")
        // Not mid-attack or mid-cast when the nova starts.
        ymir.attacking = false
        ymir.casting = false
        ymir.mana = 0
        const enemies = scene.enemyTeam.getChildren()
        const near = enemies.find((creature) => creature.name === "zombie")
        const far = enemies.find((creature) => creature.name === "slime")
        ymir.body.reset(near.x, near.y + 90)
        far.body.reset(ymir.x < scene.scale.width / 2 ? scene.scale.width - 60 : 60, ymir.y)
        for (const creature of [ymir, ...enemies]) creature.body.setVelocity(0, 0)
        const distances = Object.fromEntries(enemies.map((enemy) => [`${enemy.name}#${enemy.id ?? enemies.indexOf(enemy)}`, Math.round(Math.hypot(enemy.x - ymir.x, enemy.y - ymir.y))]))
        const resources = () => ({
            textures: game.textures.getTextureKeys().filter((key) => key === "ymir" || key.startsWith("ymir-")).length,
            animations: game.anims.anims.keys().filter((key) => key.startsWith("ymir-")).length,
        })
        const before = resources()
        const circles = []
        const shieldFx = []
        const started = performance.now()
        const caster = () => ({ x: Math.round(ymir.x), y: Math.round(ymir.y) })
        const addGraphics = scene.add.graphics
        scene.add.graphics = function (...args) {
            const graphic = addGraphics.apply(this, args)
            const strokeCircle = graphic.strokeCircle
            graphic.strokeCircle = function (x, y, radius) {
                circles.push({ ms: Math.round(performance.now() - started), x: Math.round(x), y: Math.round(y), radius: Math.round(radius), caster: caster(), casting: ymir.casting, depthAboveCaster: graphic.depth > ymir.depth })
                return strokeCircle.call(this, x, y, radius)
            }
            return graphic
        }
        const addExisting = scene.add.existing
        scene.add.existing = function (object) {
            if (object?.constructor?.name === "MagicShieldFx") shieldFx.push({ ms: Math.round(performance.now() - started), x: Math.round(object.x), y: Math.round(object.y), caster: caster(), casting: ymir.casting })
            return addExisting.call(this, object)
        }
        const granted = []
        const onShield = (value) => granted.push({ ms: Math.round(performance.now() - started), value: Math.round(value) })
        ymir.on("gain-shield", onShield)
        const state = scene.state
        const frozen = new Map()
        const played = new Set()
        try {
            ymir.castAbility()
            const atCast = { casting: ymir.casting, moveLocked: ymir.moveLocked, animation: ymir.anims.currentAnim?.key ?? null, expected: `ymir-casting-${ymir.facing}` }
            await new Promise((resolve) => {
                const tick = () => {
                    if (ymir.casting && ymir.anims.currentAnim) played.add(ymir.anims.currentAnim.key)
                    enemies.forEach((enemy, index) => {
                        if (enemy.frozen && !frozen.has(index)) frozen.set(index, { name: enemy.name, ms: Math.round(performance.now() - started), distance: Math.round(Math.hypot(enemy.x - ymir.x, enemy.y - ymir.y)) })
                    })
                    if ((!ymir.casting && shieldFx.length) || performance.now() - started > 180000) resolve()
                    else requestAnimationFrame(tick)
                }
                tick()
            })
            return {
                atCast,
                atEnd: { casting: ymir.casting, moveLocked: ymir.moveLocked },
                distances,
                frozen: [...frozen.values()],
                nearFrozen: [...frozen.keys()].includes(enemies.indexOf(near)),
                farFrozen: [...frozen.keys()].includes(enemies.indexOf(far)),
                circles: { count: circles.length, first: circles[0], last: circles.at(-1), offCenter: circles.filter((circle) => circle.x !== circle.caster.x || circle.y !== circle.caster.y).length, belowCaster: circles.filter((circle) => !circle.depthAboveCaster).length },
                shieldFx,
                playedWhileCasting: [...played],
                state,
                shieldGranted: granted,
                before,
                after: resources(),
                texture: ymir.texture.key,
            }
        } finally {
            scene.add.graphics = addGraphics
            scene.add.existing = addExisting
            ymir.off("gain-shield", onShield)
        }
    })
    // Back to the preparation phase for the next sections.
    await page.evaluate(() => window.__gri64Game.scene.getScene("Game").resetFloor?.())
    await page.waitForFunction(() => window.__gri64Game.scene.getScene("Game").state === "idle", null, { timeout: 60000 }).catch(() => undefined)
    if (!freezingNova.atCast.casting || !freezingNova.atCast.moveLocked) problems.push(`freezing nova: Ymir not channeling at the cast ${JSON.stringify(freezingNova.atCast)}`)
    if (freezingNova.atEnd.casting || freezingNova.atEnd.moveLocked) problems.push(`freezing nova: Ymir still locked after the nova ${JSON.stringify(freezingNova.atEnd)}`)
    if (!freezingNova.circles.count || freezingNova.circles.offCenter) problems.push(`freezing nova: ring not centered on Ymir ${JSON.stringify(freezingNova.circles)}`)
    if (freezingNova.circles.belowCaster) problems.push("freezing nova: ring drawn below Ymir")
    // The atlas channel clip plays from the cast and is the only animation while the wave expands.
    if (freezingNova.atCast.animation !== freezingNova.atCast.expected) problems.push(`freezing nova: playing ${freezingNova.atCast.animation} at the cast, expected ${freezingNova.atCast.expected}`)
    if (freezingNova.playedWhileCasting.some((key) => !key.startsWith("ymir-casting-"))) problems.push(`freezing nova: other animations during the wave ${JSON.stringify(freezingNova.playedWhileCasting)}`)
    if (!freezingNova.nearFrozen) problems.push(`freezing nova: the nearby enemy was not frozen ${JSON.stringify(freezingNova.frozen)}`)
    if (freezingNova.farFrozen) problems.push("freezing nova: an enemy out of reach was frozen")
    if (freezingNova.shieldFx.length !== 1 || freezingNova.shieldFx.some((entry) => entry.x !== entry.caster.x || entry.y !== entry.caster.y || entry.casting)) problems.push(`freezing nova: shield FX ${JSON.stringify(freezingNova.shieldFx)}`)
    if (freezingNova.state !== "fighting") problems.push(`freezing nova: cast in state ${freezingNova.state}, not during a round`)
    if (freezingNova.shieldGranted.length !== 1 || !(freezingNova.shieldGranted[0].value > 0)) problems.push(`freezing nova: shield granted ${JSON.stringify(freezingNova.shieldGranted)}, expected one positive grant`)
    if (JSON.stringify(freezingNova.before) !== JSON.stringify(freezingNova.after) || freezingNova.texture !== "ymir") problems.push(`freezing nova: resources changed ${JSON.stringify(freezingNova)}`)

    // The fight itself, stepped deterministically.
    log("battle", "fight")
    await page.evaluate(({ players, enemies }) => window.__gri64Roster(players, enemies), { players, enemies })
    await startFight(page)
    // Combat capture: a real frame while the round is still being fought, with atlas and legacy units on the field.
    await sleep(2500)
    const captureState = await page.evaluate(() => {
        const scene = window.__gri64Game.scene.getScene("Game")
        const alive = (name) => [...scene.playerTeam.getChildren(), ...scene.enemyTeam.getChildren()].filter((creature) => creature.active && creature.name === name).length
        return { state: scene.state, ymir: alive("ymir"), skeleton: alive("skeleton"), zombie: alive("zombie"), armored_skeleton: alive("armored_skeleton"), arthas: alive("arthas") }
    })
    await page.locator("canvas").first().screenshot({ path: join(OUT, "battle-ymir.png"), timeout: 120000 })
    const stillFighting = await page.evaluate(() => window.__gri64Game.scene.getScene("Game").state === "fighting")
    if (captureState.state !== "fighting" || !stillFighting) problems.push(`battle capture: taken in state ${captureState.state}, not while fighting`)
    if (!captureState.ymir || !(captureState.armored_skeleton || captureState.arthas)) problems.push(`battle capture: atlas and legacy units not both on the field ${JSON.stringify(captureState)}`)
    const combat = await page.evaluate(() => {
        const game = window.__gri64Game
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
                        const check = (depthChecks[creature.name] ??= { samples: 0, gridRow: 0, notUpdatedByGame: 0, mismatches: [] })
                        const row = scene.grid.worldToCell(creature.x, creature.y)?.row
                        const rowBefore = rowsBefore.get(creature)
                        if (!row) check.notUpdatedByGame += 1
                        else {
                            check.samples += 1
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
    const ymir = combat.depthChecks.ymir
    if (!Object.keys(combat.played).some((key) => key.startsWith("ymir-"))) problems.push("battle: ymir played no animation")
    if (JSON.stringify(combat.bodies.ymir ?? []) !== JSON.stringify([EXPECTED_BODY])) problems.push(`battle: ymir body ${JSON.stringify(combat.bodies.ymir)}, expected only ${EXPECTED_BODY}`)
    if (!ymir || ymir.samples === 0) problems.push("battle: ymir has no depth sample")
    else if (ymir.gridRow !== ymir.samples) problems.push(`battle: ymir drawn off its grid row depth in ${ymir.samples - ymir.gridRow} of ${ymir.samples} samples`)
    for (const unit of units) {
        if (unit.size !== "64x64" || unit.origin !== "0.5,0.75") problems.push(`battle: ${unit.name} sprite ${unit.size} origin ${unit.origin}`)
        if (MIGRATED.some((pilot) => pilot.name === unit.name) && unit.body !== EXPECTED_BODY) problems.push(`battle: ${unit.name} created with body ${unit.body}, expected ${EXPECTED_BODY}`)
        if (MIGRATED.some((pilot) => pilot.name === unit.name) && unit.frame !== "idle_down_0") problems.push(`battle: ${unit.name} created with frame ${unit.frame}`)
    }
    await page.close()
    return { units, resources, resourcesAfterRepeats, attacks, freezingNova, capture: { ...captureState, stillFightingAfterCapture: stillFighting }, combat }
}

// ---------------------------------------------------------------------------------------------
// 4. Battle cost (atlas vs legacy) and 5. reversal through the debug menu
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
    const game = window.__gri64Game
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
        textures: Object.fromEntries(["dranho", "iago", "zombie", "skeleton", "ymir"].map((name) => {
            const source = game.textures.get(name)?.source?.[0]
            return [name, source ? `${source.width}x${source.height}` : null]
        })),
        legacyChoice: localStorage.getItem("legacy-creature-visuals"),
    }
}

/** Frame cost of a fixed fight: only consecutive frames in `fighting` with the whole roster alive. */
async function measureCost(page, pilot, label) {
    await installRoster(page)
    const players = Array.from({ length: COPIES }, () => pilot.name)
    const enemies = ["skeleton", "skeleton", "skeleton"]
    await page.evaluate(({ players, enemies }) => window.__gri64Roster(players, enemies), { players, enemies })
    await sleep(300)
    await startFight(page)
    const sample = await page.evaluate(async (seconds) => {
        const game = window.__gri64Game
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
    await page.waitForFunction(() => window.__gri64Game.scene.getScene("Game").state === "idle", null, { timeout: 60000 }).catch(() => undefined)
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

async function saveTeam(page) {
    await page.evaluate(() => {
        const scene = window.__gri64Game.scene.getScene("Game")
        window.__gri64Roster(["ymir", "iago", "dranho"], ["skeleton", "zombie"])
        scene.playerTeam.saveCurrentCharacters()
        scene.saveProgress()
    })
}

async function costAndReversalChecks() {
    log("cost and reversal")
    const page = await openPage()
    await startNewRun(page)
    // A run with some state to carry over: Ymir, Iago and Dranho on the team, then saved.
    await installRoster(page)
    await saveTeam(page)
    const start = await page.evaluate(readRun)

    const cost = {}
    for (const pilot of PILOTS) cost[pilot.name] = { atlas: await measureCost(page, pilot, "atlas") }

    await saveTeam(page)
    const beforeSwitch = await page.evaluate(readRun)
    await switchVisuals(page, PILOTS.map((pilot) => pilot.name))
    const asLegacy = await page.evaluate(readRun)
    await page.locator("canvas").first().screenshot({ path: join(OUT, "reversal-legacy.png"), timeout: 120000 })
    for (const pilot of PILOTS) cost[pilot.name].legacy = await measureCost(page, pilot, "legacy")

    await installRoster(page)
    await saveTeam(page)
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
    // Only Ymir goes back to his LPC sheet; the other migrated creatures keep their atlas.
    if (!/^832x/.test(asLegacy.textures.ymir ?? "")) problems.push(`reversal: legacy Ymir sheet not loaded ${JSON.stringify(asLegacy.textures)}`)
    for (const name of ["dranho", "iago", "zombie", "skeleton"]) if (asLegacy.textures[name] !== start.textures[name]) problems.push(`reversal: ${name} changed visual with Ymir (${asLegacy.textures[name]} vs ${start.textures[name]})`)
    if (JSON.stringify(backToAtlas.textures) !== JSON.stringify(start.textures)) problems.push(`reversal: atlas textures not restored ${JSON.stringify(backToAtlas.textures)}`)
    if (backToAtlas.legacyChoice !== null) problems.push("reversal: the legacy choice was not cleared")
    await page.close()
    const summary = (run) => ({ hydrated: run.hydrated, textures: run.textures, legacyChoice: run.legacyChoice })
    return { cost, reversal: { start: summary(start), beforeSwitch: summary(beforeSwitch), asLegacy: summary(asLegacy), beforeBack: summary(beforeBack), backToAtlas: summary(backToAtlas) } }
}

// ---------------------------------------------------------------------------------------------
// 6. Portraits in the UI (rig portrait, then the legacy one after the switch)
// ---------------------------------------------------------------------------------------------
async function portraitChecks() {
    log("portraits")
    const page = await openPage()
    const requested = new Map()
    page.on("response", (response) => {
        if (/\/portraits\//.test(response.url())) requested.set(response.url().replace(/^.*\/assets\//, ""), response.status())
    })
    const record = {
        finishedAt: Date.now(),
        floor: 12,
        comp: ["ymir", "iago", "rodolfo"].map((name, index) => ({ name, id: `gri64-${name}`, level: index + 1, items: [] })),
        traits: [],
    }

    const openDebugMenu = async () => {
        await page.getByRole("button", { name: "Open debug menu" }).click()
        await sleep(500)
    }
    const closeMenus = async () => {
        for (let attempt = 0; attempt < 3 && !(await page.getByRole("button", { name: "Open debug menu" }).isVisible()); attempt++) {
            await page.keyboard.press("Escape")
            await sleep(300)
            await page.evaluate(() => document.body.click())
            await sleep(400)
        }
    }
    const spawn = async (names) => {
        await openDebugMenu()
        const input = page.getByRole("combobox", { name: "character" })
        for (const name of names) {
            await input.click()
            await input.fill(name)
            await page.getByRole("option", { name, exact: true }).click()
            await input.locator("xpath=ancestor::form").getByRole("button", { name: "spawn" }).click()
            await sleep(500)
        }
        await closeMenus()
        await sleep(800)
    }
    const avatars = () =>
        page.evaluate(() =>
            [...document.querySelectorAll('img[src*="portraits/"]')]
                .filter((img) => img.getBoundingClientRect().width > 0)
                .map((img) => ({ src: img.getAttribute("src"), size: Math.round(img.getBoundingClientRect().width), loaded: img.complete && img.naturalWidth > 0 }))
        )
    const captureTraitTooltip = async (file) => {
        const buttons = page.locator("button").filter({ has: page.locator(".MuiAvatar-square") })
        const count = await buttons.count()
        for (let index = 0; index < count; index++) {
            await buttons.nth(index).hover()
            await sleep(400)
            const tooltip = page.locator('[role="tooltip"]').filter({ has: page.locator('img[src*="portraits/ymir"]') })
            if (await tooltip.count()) {
                const list = await tooltip.first().evaluate((element) =>
                    [...element.querySelectorAll('img[src*="portraits/"]')].map((img) => ({ src: img.getAttribute("src"), size: Math.round(img.getBoundingClientRect().width), loaded: img.complete && img.naturalWidth > 0 }))
                )
                await tooltip.first().screenshot({ path: join(OUT, file) })
                await page.mouse.move(800, 990)
                await sleep(300)
                return list
            }
        }
        problems.push(`no trait tooltip lists Ymir (${file})`)
        return []
    }
    const captureAround = async (selector, file) => {
        const box = await page.evaluate((query) => {
            const rects = [...document.querySelectorAll(query)].map((element) => element.getBoundingClientRect()).filter((rect) => rect.width > 0)
            if (!rects.length) return null
            const left = Math.min(...rects.map((rect) => rect.left))
            const top = Math.min(...rects.map((rect) => rect.top))
            return { x: Math.max(0, left - 24), y: Math.max(0, top - 24), width: Math.max(...rects.map((rect) => rect.right)) - left + 48, height: Math.max(...rects.map((rect) => rect.bottom)) - top + 48 }
        }, selector)
        if (!box) {
            problems.push(`nothing to capture for ${file}`)
            return
        }
        await page.screenshot({ path: join(OUT, file), clip: box })
    }
    const captureHistory = async (prefix) => {
        await page.getByRole("button", { name: "Open menu" }).click()
        await page.getByRole("button", { name: "Histórico" }).click()
        await page.getByRole("tab", { name: /Runs/ }).click()
        await sleep(800)
        const result = await avatars()
        await captureAround('[role="dialog"] img[src*="portraits/"]', `${prefix}-history.png`)
        await page.getByRole("button", { name: "Fechar histórico" }).click()
        await sleep(300)
        await closeMenus()
        return result
    }
    const capture = async (prefix) => {
        const hud = await captureTraitTooltip(`${prefix}-traits.png`)
        await page.screenshot({ path: join(OUT, `${prefix}-hud.png`) })
        const history = await captureHistory(prefix)
        return { hud, history }
    }
    const switchYmir = async (useLegacy) => {
        await openDebugMenu()
        const toggle = page.getByLabel("ymir (LPC)")
        if ((await toggle.isChecked()) !== useLegacy) await toggle.click()
        await Promise.all([page.waitForEvent("load", { timeout: 120000 }), page.getByRole("button", { name: "aplicar e recarregar" }).click()])
        await page.getByRole("button", { name: "Continuar" }).click({ timeout: 180000 })
        await waitGame(page)
    }

    await page.goto(URL)
    await page.evaluate((value) => localStorage.setItem("gamerecords", JSON.stringify([value])), record)
    await page.reload()
    await page.getByRole("button", { name: "Nova Masmorra" }).click()
    await waitGame(page)
    await spawn(["ymir", "iago"])

    const atlas = await capture("atlas")
    await switchYmir(true)
    const legacy = await capture("legacy")
    const legacyChoice = await page.evaluate(() => localStorage.getItem("legacy-creature-visuals"))
    await switchYmir(false)
    const restored = await captureTraitTooltip("restored-traits.png")
    await page.close()

    const sources = (list) => [...new Set(list.map((avatar) => avatar.src))].sort()
    const expectShown = (label, list, wanted) => {
        for (const src of wanted) if (!sources(list).includes(src)) problems.push(`${label}: ${src} not shown (got ${sources(list).join(", ")})`)
        for (const avatar of list) if (!avatar.loaded) problems.push(`${label}: ${avatar.src} did not load`)
    }
    expectShown("atlas hud", atlas.hud, ["assets/portraits/ymir-rig.webp"])
    expectShown("atlas history", atlas.history, ["assets/portraits/ymir-rig.webp", "assets/portraits/iago-rig.webp", "assets/portraits/rodolfo.webp"])
    expectShown("legacy hud", legacy.hud, ["assets/portraits/ymir.webp"])
    expectShown("legacy history", legacy.history, ["assets/portraits/ymir.webp", "assets/portraits/iago-rig.webp", "assets/portraits/rodolfo.webp"])
    if (sources(legacy.hud).includes("assets/portraits/ymir-rig.webp")) problems.push("legacy hud still shows ymir-rig.webp")
    if (legacyChoice !== JSON.stringify(["ymir"])) problems.push(`legacy choice stored as ${legacyChoice}`)
    expectShown("restored", restored, ["assets/portraits/ymir-rig.webp"])
    return { atlas, legacy: { choice: legacyChoice, ...legacy }, restored, requested: Object.fromEntries([...requested].sort()) }
}

try {
    // GF_ONLY=preview,load,battle,cost,portraits runs a subset (debugging); the evidence run runs everything.
    const only = process.env.GF_ONLY ? process.env.GF_ONLY.split(",") : undefined
    const runs = (section) => !only || only.includes(section)
    if (runs("preview")) evidence.preview = await previewChecks()
    if (runs("load")) evidence.load = await loadChecks()
    if (runs("battle")) evidence.battle = await battleChecks()
    if (runs("cost")) Object.assign(evidence, await costAndReversalChecks())
    if (runs("portraits")) evidence.portraits = await portraitChecks()
} catch (error) {
    problems.push(`script: ${error?.stack ?? error}`)
}

evidence.problems = problems
evidence.ok = problems.length === 0
writeFileSync(join(OUT, "ymir-check.json"), `${JSON.stringify(evidence, null, 2)}\n`)
log("ok", evidence.ok, "problems", problems.length)
if (problems.length) console.log(problems.join("\n"))
await browser.close()
process.exit(evidence.ok ? 0 : 1)
