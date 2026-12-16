// GRI-50 evidence: Megumin's load time through the game's Phaser loader and a real fight.
//
//   GF_URL=http://127.0.0.1:7159/ node megumin-check.mjs   (needs `playwright` resolvable, as pilots-check.mjs)
//
// Runs against the Vite dev server of this branch and writes megumin-check.json next to itself.
//
// 1. Load (same method as docs/evidence/gri-36/pilots-check.mjs): each sample runs the game's own
//    visual definition (`migratedCreatureVisual`, LPC or atlas) in a probe scene, with probe keys and
//    cache-busting URLs, and ends on the loader `complete`. A sample only counts when the texture
//    exists and, for the atlas, its animation data is in the JSON cache.
// 2. Fight (atlas, real Phaser): Megumin with migrated and legacy creatures. Records the textures and
//    animation definitions of Megumin before and after a second copy joins; origin, Arcade body and
//    depth (grid row) of both copies over the whole fight; for every Fireball the animation, frame and
//    time since the attack started against the configured impact; for every Explosion the step, the
//    caster's mana and where the effect appears against its target.
import { chromium } from "playwright"
import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import os from "node:os"

const URL = process.env.GF_URL ?? "http://127.0.0.1:7159/"
const OUT = process.env.GF_OUT ?? dirname(fileURLToPath(import.meta.url))
const LOAD_RUNS = Number(process.env.GF_LOAD_RUNS ?? 7)
const STEP_MS = 1000 / 60
const EXPECTED_ORIGIN = "0.5,0.75"
const EXPECTED_FRAME = "64x64"
const EXPECTED_BODY = "64x64@0,0"
mkdirSync(OUT, { recursive: true })

const median = (values) => {
    const sorted = [...values].sort((a, b) => a - b)
    return sorted.length ? sorted[Math.floor(sorted.length / 2)] : null
}
const round = (value, digits = 1) => (value == null ? null : Math.round(value * 10 ** digits) / 10 ** digits)
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] })
const problems = []
const evidence = {
    url: URL,
    checkedAt: new Date().toISOString(),
    environment: { platform: `${os.type()} ${os.release()}`, cpus: os.cpus().length, browser: `chromium ${browser.version()}`, renderer: "WebGL (SwiftShader, headless)" },
}

async function openGame() {
    const page = await browser.newPage({ viewport: { width: 1120, height: 840 } })
    page.setDefaultTimeout(120000)
    page.on("pageerror", (error) => problems.push(`pageerror: ${error}`))
    page.on("console", (message) => {
        if ((message.type() === "error" || message.type() === "warning") && /Missing creature animation|Frame missing|Failed to process file|__MISSING/i.test(message.text())) problems.push(`console ${message.type()}: ${message.text()}`)
    })
    page.on("response", (response) => {
        if (response.status() >= 400) problems.push(`HTTP ${response.status()} ${response.url()}`)
    })
    await page.addInitScript(() => {
        localStorage.clear()
        const games = []
        Object.defineProperty(Object.prototype, "removeCanvas", {
            configurable: true,
            set(value) {
                Object.defineProperty(this, "removeCanvas", { value, writable: true, configurable: true, enumerable: true })
                if (this.textures && this.anims && this.scene) games.push(this)
            },
        })
        Object.defineProperty(window, "__gri50Game", { get: () => games.filter((game) => game.canvas?.isConnected).at(-1) })
    })
    await page.goto(URL, { waitUntil: "commit" })
    await page.getByRole("button", { name: "Nova Masmorra" }).click()
    await page.waitForFunction(() => window.__gri50Game?.scene?.getScene("Game")?.sys?.isActive())
    await sleep(1500)
    return page
}

async function loadChecks(page) {
    const rows = await page.evaluate(async (runs) => {
        const { migratedCreatureVisual } = await import("/src/game/creature/visual/migratedCreatureVisual.ts")
        const game = window.__gri50Game
        const loadOnce = (kind, run) =>
            new Promise((resolve) => {
                const probe = `gri50-probe-${kind}-${run}`
                const scene = game.scene.add(probe, {}, true)
                scene.load.setPath("assets")
                const bust = `gri50probe=${run}-${Date.now()}`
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
                const visual = migratedCreatureVisual("megumin", kind === "legacy" ? new Set(["megumin"]) : new Set())
                scene.load.once("complete", () => {
                    const elapsed = performance.now() - started
                    const texture = game.textures.exists(probeKey(visual.textureKey)) ? game.textures.get(probeKey(visual.textureKey)) : null
                    const source = texture?.source?.[0]
                    const data = kind === "atlas" ? scene.cache.json.get(probeKey(`${visual.textureKey}-atlas-data`)) : null
                    const ready = Boolean(source) && (kind !== "atlas" || Boolean(data?.animations && Object.keys(data.animations).length))
                    game.scene.stop(probe)
                    game.scene.remove(probe)
                    // Count before `remove`: it destroys the texture and empties its frames.
                    const frames = texture ? texture.getFrameNames().length : 0
                    const page = source ? { width: source.width, height: source.height } : null
                    if (texture) game.textures.remove(texture)
                    resolve({ ms: elapsed, page, ready, calls, frames })
                })
                visual.preload({ load })
                const started = performance.now()
                scene.load.start()
            })
        const result = []
        for (const kind of ["legacy", "atlas"]) {
            const samples = []
            let last = null
            let notReady = 0
            for (let run = 0; run < runs; run++) {
                last = await loadOnce(kind, run)
                if (last.ready) samples.push(last.ms)
                else notReady += 1
            }
            result.push({ visual: kind, loaderCalls: last.calls, samples, notReady, page: last.page, textureFrames: last.frames })
        }
        return result
    }, LOAD_RUNS)
    for (const row of rows) {
        if (row.textureFrames < 2) problems.push(`load ${row.visual}: the loaded texture has ${row.textureFrames} frames`)
        if (row.notReady > 0 || row.samples.length !== LOAD_RUNS) problems.push(`load ${row.visual}: ${row.notReady} of ${LOAD_RUNS} loads ended without the data to animate`)
        if (row.visual === "atlas" && !(row.loaderCalls.includes("atlas") && row.loaderCalls.includes("json"))) problems.push(`load atlas: the game definition did not load the atlas and its animation data (${row.loaderCalls})`)
    }
    return rows.map((row) => ({ ...row, samples: row.samples.map((value) => round(value)), medianMs: round(median(row.samples)), rgbaBytes: row.page ? row.page.width * row.page.height * 4 : null }))
}

async function fightChecks(page) {
    const result = await page.evaluate(async (stepMs) => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const game = window.__gri50Game
        const scene = game.scene.getScene("Game")
        const width = scene.scale.width
        const height = scene.scale.height
        for (const team of [scene.playerTeam, scene.enemyTeam]) for (const unit of [...team.getChildren()]) team.remove(unit, true, true)
        const resources = () => ({
            textures: game.textures.getTextureKeys().filter((key) => key === "megumin" || key.startsWith("megumin-")).length,
            animations: game.anims.anims.keys().filter((key) => key.startsWith("megumin-")).length,
            textureSize: (() => {
                const source = game.textures.get("megumin")?.source?.[0]
                return source ? `${source.width}x${source.height}` : null
            })(),
        })
        const addPlayer = (name, index) => {
            const unit = CharacterRegistry.create(name, scene, `gri50-${name}-${index}`)
            scene.playerTeam.add(unit)
            unit.refreshStats()
            unit.body.reset(width * (0.3 + 0.13 * index), height * 0.72)
            return unit
        }
        const first = addPlayer("megumin", 0)
        const beforeSecondCopy = resources()
        const second = addPlayer("megumin", 1)
        const afterSecondCopy = resources()
        addPlayer("dranho", 2)
        addPlayer("fandral", 3)
        ;["zombie", "skeleton", "zombie", "skeleton"].forEach((name, index) => {
            const monster = MonsterRegistry.create(name, scene)
            scene.enemyTeam.add(monster)
            monster.refreshStats()
            monster.body.reset(width * (0.3 + 0.13 * index), height * 0.28)
        })

        let step = 0
        const mages = [first, second]
        const fireballs = []
        const explosions = []
        const attackStart = new Map()
        for (const mage of mages) {
            mage.on("animationstart", (animation) => {
                if (/-attacking[12]?-/.test(animation.key)) attackStart.set(mage, { step, key: animation.key })
            })
            const land = mage.landAttack.bind(mage)
            mage.landAttack = () => {
                const animation = mage.anims.currentAnim
                const action = animation?.key.split("-")[1]
                const started = attackStart.get(mage)
                fireballs.push({
                    mage: mage.id,
                    step,
                    key: animation?.key,
                    frame: mage.anims.currentFrame?.index,
                    frames: animation?.frames.length,
                    configuredImpact: mage.getAttackAnimationImpactFrame(action),
                    msSinceAttackStart: started?.key === animation?.key ? Math.round((step - started.step) * stepMs) : null,
                    attackMs: Math.round(1000 / mage.getAttackingSpeed()),
                })
                land()
            }
            // Step on which the mana bar filled, and the entry into `startCastingAbility` (which
            // empties the mana before `castAbility`): the Explosion must follow both without delay.
            // A gain that fills the bar may start the cast inside `gainMana` itself: then the bar
            // filled on this very step.
            let fullManaStep = null
            let gaining = false
            const gainMana = mage.gainMana.bind(mage)
            mage.gainMana = (...args) => {
                gaining = true
                try {
                    return gainMana(...args)
                } finally {
                    gaining = false
                    if (fullManaStep === null && mage.mana >= mage.maxMana) fullManaStep = step
                }
            }
            let castEntry = null
            const startCasting = mage.startCastingAbility.bind(mage)
            mage.startCastingAbility = () => {
                const filled = mage.mana >= mage.maxMana && gaining ? step : fullManaStep
                castEntry = { step, fullManaStep: filled, mana: { value: Math.round(mage.mana), max: Math.round(mage.maxMana) } }
                fullManaStep = null
                startCasting()
            }
            const cast = mage.castAbility.bind(mage)
            mage.castAbility = (...args) => {
                const target = mage.target
                const entry = castEntry
                castEntry = null
                const before = new Set(scene.children.list)
                cast(...args)
                const created = scene.children.list.filter((object) => !before.has(object))
                const explosion = created.find((object) => object.constructor?.name === "Explosion")
                explosions.push({
                    mage: mage.id,
                    step,
                    castEntryStep: entry?.step ?? null,
                    fullManaStep: entry?.fullManaStep ?? null,
                    mana: entry?.mana ?? null,
                    target: target ? { name: target.name, x: Math.round(target.x), y: Math.round(target.y) } : null,
                    explosion: explosion ? { x: Math.round(explosion.x), y: Math.round(explosion.y), depth: explosion.depth } : null,
                    created: created.map((object) => object.constructor?.name),
                })
            }
        }

        const requested = scene.requestStartRound()
        const geometry = { origins: new Set(), bodies: new Set(), frames: new Set(), depth: { samples: 0, gridRow: 0, mismatches: [] } }
        game.loop.sleep()
        let time = performance.now()
        try {
            while (step < 60 * 40 && scene.state === "fighting") {
                step += 1
                time += stepMs
                const rowsBefore = new Map(mages.map((mage) => [mage, scene.grid.worldToCell(mage.x, mage.y)?.row]))
                game.headlessStep(time, stepMs)
                for (const mage of mages) {
                    if (!mage.active || !mage.body) continue
                    geometry.origins.add(`${mage.originX},${mage.originY}`)
                    geometry.bodies.add(`${mage.body.width}x${mage.body.height}@${mage.body.offset.x},${mage.body.offset.y}`)
                    geometry.frames.add(`${mage.width}x${mage.height}`)
                    const row = scene.grid.worldToCell(mage.x, mage.y)?.row
                    if (!row) continue
                    geometry.depth.samples += 1
                    const rowBefore = rowsBefore.get(mage)
                    if (mage.depth === row || (rowBefore && rowBefore !== row && mage.depth === rowBefore)) geometry.depth.gridRow += 1
                    else geometry.depth.mismatches.push({ step, row, depth: mage.depth })
                }
            }
        } finally {
            game.loop.wake()
        }
        return {
            requested,
            steps: step,
            endState: scene.state,
            beforeSecondCopy,
            afterSecondCopy,
            afterFight: resources(),
            geometry: { origins: [...geometry.origins], bodies: [...geometry.bodies], frameSizes: [...geometry.frames], depth: geometry.depth },
            fireballs,
            explosions,
        }
    }, STEP_MS)

    if (!result.requested) problems.push("fight: the round did not start")
    if (JSON.stringify(result.beforeSecondCopy) !== JSON.stringify(result.afterSecondCopy)) problems.push("fight: the second Megumin added textures or animation definitions")
    if (result.beforeSecondCopy.textures !== 1 || result.beforeSecondCopy.animations !== 20) problems.push(`fight: Megumin uses ${result.beforeSecondCopy.textures} textures and ${result.beforeSecondCopy.animations} animation definitions`)
    // Exact values of every creature sprite (origin of `Creature`, 64x64 frame, full-frame Arcade body).
    for (const [label, values, expected] of [
        ["origin", result.geometry.origins, EXPECTED_ORIGIN],
        ["frame size", result.geometry.frameSizes, EXPECTED_FRAME],
        ["body", result.geometry.bodies, EXPECTED_BODY],
    ]) {
        if (values.length !== 1 || values[0] !== expected) problems.push(`fight: ${label} ${JSON.stringify(values)}, expected only ${expected}`)
    }
    if (result.geometry.depth.mismatches.length) problems.push(`fight: ${result.geometry.depth.mismatches.length} depth samples off the grid row`)
    if (result.fireballs.length === 0) problems.push("fight: no Fireball was released")
    for (const fireball of result.fireballs) {
        if (!/^megumin-attacking[12]-/.test(fireball.key ?? "")) problems.push(`fight: Fireball from ${fireball.key}`)
        if (fireball.frame !== fireball.configuredImpact) problems.push(`fight: Fireball on frame ${fireball.frame}, configured ${fireball.configuredImpact}`)
        const expected = ((fireball.configuredImpact - 1) / fireball.frames) * fireball.attackMs
        if (fireball.msSinceAttackStart != null && Math.abs(fireball.msSinceAttackStart - expected) > 2 * STEP_MS) problems.push(`fight: Fireball ${fireball.msSinceAttackStart} ms after the attack started, expected ${Math.round(expected)}`)
        fireball.expectedMs = Math.round(expected)
    }
    if (!result.fireballs.some((fireball) => fireball.key?.includes("attacking1")) || !result.fireballs.some((fireball) => fireball.key?.includes("attacking2"))) problems.push("fight: both atlas attacks should have played")
    if (result.explosions.length === 0) problems.push("fight: no Explosion was cast")
    for (const cast of result.explosions) {
        if (!cast.mana || cast.mana.value < cast.mana.max) problems.push(`fight: Explosion cast outside a full mana bar (${JSON.stringify(cast.mana)})`)
        if (cast.castEntryStep !== cast.step) problems.push(`fight: Explosion on step ${cast.step}, cast started on step ${cast.castEntryStep}`)
        if (cast.fullManaStep === null || cast.step - cast.fullManaStep > 1) problems.push(`fight: Explosion on step ${cast.step}, mana full since step ${cast.fullManaStep}`)
        if (!cast.explosion || !cast.target || cast.explosion.x !== cast.target.x || cast.explosion.y !== cast.target.y) problems.push(`fight: Explosion away from its target (${JSON.stringify(cast)})`)
    }
    return result
}

try {
    const page = await openGame()
    evidence.load = await loadChecks(page)
    evidence.fight = await fightChecks(page)
    await page.locator("canvas").first().screenshot({ path: join(OUT, "combate-final.png") })
} catch (error) {
    problems.push(`script: ${error?.stack ?? error}`)
} finally {
    evidence.problems = problems
    writeFileSync(join(OUT, "megumin-check.json"), `${JSON.stringify(evidence, null, 2)}\n`)
    await browser.close()
}
console.log(problems.length ? problems.join("\n") : "megumin-check: no problems")
process.exitCode = problems.length ? 1 : 0
