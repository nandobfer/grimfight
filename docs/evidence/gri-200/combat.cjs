// Run with the baseline and candidate Vite servers on 5188 and 5187 respectively.
const { chromium } = require("playwright-core")
const { writeFileSync } = require("node:fs")
const assert = require("node:assert/strict")

async function measure(browser, phase, touch) {
    const page = await browser.newPage({ hasTouch: touch, viewport: { width: 1280, height: 720 } })
    const mode = touch ? "canvas" : "webgl"
    page.setDefaultTimeout(150000)
    const errors = []
    page.on("pageerror", (e) => errors.push(e.message))
    await page.route("https://fonts.googleapis.com/**", (r) => r.abort())
    await page.goto(`http://127.0.0.1:${phase === "before" ? 5188 : 5187}`, { waitUntil: "domcontentloaded" })
    await page.evaluate(async () => {
        const { EventBus } = await import("/src/game/tools/EventBus.ts")
        EventBus.on("game-ready", (s) => (window.scene = s))
        let n = 200
        Math.random = () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296
    })
    for (const name of [/^Jogar$/, /Torre Infinita/, /Masmorra/i]) await page.getByRole("button", { name }).first().click()
    await page.waitForFunction(() => window.scene?.preparation)
    if (touch) {
        for (const index of [0, 1, 2]) {
            if (index)
                await page.evaluate(async (i) => {
                    const { arenas } = await import("/src/game/systems/Arena/ArenaPresets.ts")
                    const { EventBus } = await import("/src/game/tools/EventBus.ts")
                    await new Promise((resolve) => {
                        EventBus.once("game-ready", () => resolve(true))
                        window.scene.applyArena(arenas[i], true)
                    })
                }, index)
            for (const theme of ["dark-dungeon", "infernal-throne"]) {
                await page.evaluate((theme) => window.scene.applyArenaTheme({ theme, seed: 42 }), theme)
                await page.waitForTimeout(300)
                await page.screenshot({ path: `${__dirname}/${phase}-${theme}-${index}.jpg`, type: "jpeg", quality: 88 })
            }
        }
    }
    const data = await page.evaluate(async () => {
        const { SniperTrait } = await import("/src/game/systems/Traits/SniperTrait.ts")
        const { Nightedge } = await import("/src/game/systems/Items/completed/Nightedge.ts")
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { ShadowStepSmokeFx } = await import("/src/game/fx/ShadowStepSmokeFx.ts")
        const { replayTeleportSmoke } = await import("/src/game/fx/Blood.ts")
        const s = window.scene,
            results = []
        s.game.loop.sleep()
        s.requestStartRound()
        if (s.state !== "fighting") throw Error("Round failed to start")
        const enemy = s.enemyTeam.getChildren()[0]
        let n = 200,
            draws = 0
        Math.random = () => {
            draws++
            return (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296
        }
        for (const preset of ["low", "normal", "high"]) {
            s.graphicsQuality.setPreset(preset)
            for (const kind of ["nightedge", "sniper", "both"]) {
                const unit = CharacterRegistry.create("arthas", s, `${preset}${kind}`)
                unit.refreshStats()
                unit.setPosition(300, 300)
                unit.health = unit.maxHealth = 1000
                const durations = []
                const remove = unit.removeFromEnemyTarget.bind(unit)
                unit.removeFromEnemyTarget = (duration) => {
                    durations.push(duration)
                    remove(duration)
                }
                if (kind !== "sniper") new Nightedge(s, undefined, true).applyModifier(unit)
                if (kind !== "nightedge") {
                    const sniper = new SniperTrait([unit.name])
                    sniper.activeStage = sniper.maxStage
                    sniper.applyModifier(unit)
                }
                if (kind === "both") {
                    const fx = new ShadowStepSmokeFx(s, unit)
                    replayTeleportSmoke(s)
                    fx.arrive(unit)
                    replayTeleportSmoke(s)
                }
                const loss = unit.takeDamage(2000, enemy, "true", false)
                const particles = s.children.list
                    .filter((o) => o.type === "ParticleEmitter")
                    .flatMap((o) => o.alive.map((p) => [p.velocityX, p.velocityY, p.lifeCurrent]))
                results.push({
                    kind,
                    preset,
                    loss,
                    hp: unit.health,
                    durations,
                    draws,
                    next: Math.random(),
                    alive: s.particleBursts.aliveParticles,
                    particles,
                })
            }
        }
        return { webgl: !!s.game.renderer.gl, smoke: s.textures.exists("fx-threshold-smoke"), results }
    })
    await page.close()
    writeFileSync(`${__dirname}/${mode}-${phase}.json`, JSON.stringify(data, null, 2))
    assert.deepEqual(errors, [])
    assert.equal(data.webgl, !touch)
    assert.equal(data.smoke, phase === "after")
    for (const event of data.results) assert.ok(event.durations.length && event.particles.length)
    return data.results
}
async function run() {
    const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] })
    try {
        for (const touch of [true, false]) {
            const baseline = await measure(browser, "before", touch)
            assert.deepEqual(await measure(browser, "after", touch), baseline)
            console.log(touch ? "Canvas" : "WebGL", "matched")
        }
    } finally {
        await browser.close()
    }
}
run()
