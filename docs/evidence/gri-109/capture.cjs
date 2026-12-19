const { chromium } = require("playwright-core")
const fs = require("node:fs")
const compareBase = process.argv.includes("--compare-base")
const videoPass = process.argv.includes("--video")
const bench = process.argv.includes('--bench')
const webgl = process.argv.includes('--webgl')
const os = require('node:os')
const assert = require('node:assert/strict')

async function benchmark(page, theme, cycle = ['infernal-throne', 'dark-dungeon']) {
    const load = os.loadavg()[0]
    const result = await page.evaluate(async ({ theme, webgl, cycle }) => {
        const { game, lights, performanceMonitor: monitor } = s
        const gl = game.renderer.gl
        if (!!gl !== webgl) throw Error('Unexpected renderer')
        const ext = gl?.getExtension('WEBGL_debug_renderer_info')
        const renderer = gl ? gl.getParameter(ext?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) : 'Canvas'
        s.graphicsQuality.setPreset('normal')
        const rendered = () => new Promise(resolve => game.events.once('postrender', () => resolve()))
        // Count the uniform submitted by LightPipeline after culling, not registered objects.
        let count = 0
        let fixed = 0
        // Only historical baselines have fixed flames. This encounter has no Banguela.
        const flames = () => s.children.list.filter(t => /^(fire\d+|fx-torch)$/.test(t.texture?.key ?? ''))
        const torches = new Set(flames().map(t => t.light))
        if (gl) {
            const select = lights.getLights
            lights.getLights = function (camera) {
                const selected = select.call(this, camera)
                fixed = 0
                for (const entry of selected) if (torches.has(entry.light)) fixed++
                return selected
            }
            const pipeline = s.background.pipeline
            if (pipeline.name !== 'Light2D') throw Error(`Unexpected pipeline ${pipeline.name}`)
            const original = pipeline.set1i
            pipeline.set1i = function (key, value, ...rest) {
                if (key === 'uLightCount') count = value
                return original.call(this, key, value, ...rest)
            }
        }
        if (!s.sys.isPaused() || s.combatClock.nowMs !== 0) throw Error('Uncontrolled idle step')
        // TweenManager reads Date.now independently. Advance both clocks together,
        // keeping RAF, performance.now and loop.rawDelta on the real clock.
        const epoch = Date.now(), origin = game.loop.now, step = 1000 / 60
        const callback = game.loop.callback
        let tick = 0, seed = 109
        Date.now = () => epoch + tick * step
        game.loop.callback = () => callback(origin + ++tick * step, step)
        s.physicsRate.dispose()
        s.physics.world.setFPS(60)
        s.sys.resume()
        for (let i = 0; i < 24; i++) await rendered()
        const resources = () => ({
            active: s.arenaRig?.current.fx.sprites.filter(p => p.sprite.active).length,
            visible: s.arenaRig?.current.fx.sprites.filter(p => p.sprite.visible).length,
            rooms: s.textures.getTextureKeys().filter(k => k.startsWith('room:')).length,
            textures: s.textures.getTextureKeys().length, objects: s.children.length,
            registered: lights.getLightCount(), rendered: count, fixed,
            torchObjects: flames().length, budget: s.graphicsQuality.lightBudget.inUse,
            scene: s.events.eventNames().reduce((n, k) => n + s.events.listenerCount(k), 0),
            bus: bus.eventNames().reduce((n, k) => n + bus.listenerCount(k), 0),
        })
        const swaps = []
        if ((webgl || cycle.length > 2) && theme === cycle[0]) {
            swaps.push(resources())
            for (let i = 1; i <= 22; i++) {
                s.graphicsQuality.setPreset(['normal', 'low', 'high'][i % 3])
                s.applyArenaTheme({ theme: cycle[i % cycle.length], seed: i })
                await rendered()
                swaps.push(resources())
            }
            s.graphicsQuality.setPreset('normal')
            s.applyArenaTheme({ theme, seed: 42 })
            await rendered()
            swaps.push(resources())
        } else {
            // Match the 22 swap frames and the restoration frame.
            for (let i = 0; i < 23; i++) await rendered()
        }
        const teams = [s.playerTeam, s.enemyTeam]
        const units = teams.map(t => t.getChildren().map(c => [c.name, c.x, c.y]))
        const actors = teams.flatMap(t => t.getChildren())
        const events = [], first = tick
        actors.forEach((unit, index) => {
            for (const name of ['takeDamage', 'heal', 'onAttackLand', 'die']) {
                const original = unit[name]
                unit[name] = function (...args) {
                    events.push([tick - first, index, name, actors.indexOf(this.target), typeof args[0] === 'number' ? args[0] : null])
                    return original.apply(this, args)
                }
            }
        })
        Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
        Phaser.Math.RND.sow(['combat'])
        const histogram = {}, fixedHistogram = {}
        const idle = resources()
        s.requestStartRound()
        for (let i = 0; i < 30; i++) await rendered()
        monitor.enable()
        monitor.resetFrameWindow()
        const start = performance.now(), simulationStart = Date.now()
        for (let i = 0; i < 240; i++) {
            count = 0
            await rendered()
            if (s.state !== 'fighting') throw Error('Encounter ended during measurement')
            histogram[count] = (histogram[count] || 0) + 1
            fixedHistogram[fixed] = (fixedHistogram[fixed] || 0) + 1
        }
        const elapsed = performance.now() - start
        const {frame, phases, counts, memory} = monitor.capture()
        monitor.disable()
        game.loop.callback = callback
        const combat = { simulatedMs: Date.now() - simulationStart, events, creatures: counts.creatures.value, projectiles: counts.projectiles.value }
        return { renderer, units, combat, idle, swaps, histogram, fixedHistogram, elapsed, frame, renderCpu: phases.renderCpu, counts, memory }
    }, { theme, webgl, cycle })
    assert.equal(result.frame.samples, 240)
    assert.equal(result.combat.simulatedMs, 4000)
    assert.ok(result.combat.events.some(e => e[0] > 30 && e[2] === 'takeDamage'))
    if (theme !== 'before') {
        assert.equal(result.idle.torchObjects, 0)
        assert.deepEqual(Object.keys(result.fixedHistogram), ['0'])
    }
    if (!webgl) assert.equal(result.idle.rendered, 0)
    if (result.swaps.length) {
        // Transient lights can expire or be reclaimed on the low preset.
        const { registered, rendered, budget, ...initial } = result.swaps[0]
        const { registered: endRegistered, rendered: endRendered, budget: endBudget, ...final } = result.swaps.at(-1)
        assert.deepEqual(final, initial)
        assert.ok(endRegistered <= registered && endRendered <= rendered && endBudget <= budget)
        for (const r of result.swaps) {
            assert.equal(r.rooms, 1)
            assert.equal(r.torchObjects, 0)
            assert.equal(r.registered, r.budget)
            assert.equal(r.fixed, 0)
        }
    }
    return { load: [load, os.loadavg()[0]], ...result }
}
async function run() {
    const browser = await chromium.launch({ args: webgl ? ['--enable-unsafe-swiftshader'] : ['--disable-webgl'] })
    const results = {}
    const context = await browser.newContext({
        hasTouch: !bench,
        viewport: { width: 1280, height: 720 },
        ...(videoPass ? { recordVideo: { dir: ".", size: { width: 1280, height: 720 } } } : {}),
    })
    context.setDefaultTimeout(120000)
    try {
        for (const i of bench ? [1] : [0, 1, 2])
            for (const theme of videoPass ? ["infernal-throne"] : [...(compareBase ? ["before"] : []), "dark-dungeon", "infernal-throne"]) {
                const before = theme === "before"
                const name = `${i}-${theme}`
                const page = await context.newPage()
                page.on("pageerror", (e) => console.error(e.message))
                await page.addInitScript(() => {
                    localStorage.clear()
                    let n = 104
                    const now = Date.now
                    Date.now = () => 1730000000000
                    window.resumeClock = () => {
                        const start = now()
                        Date.now = () => 1730000000000 + now() - start
                    }
                    Math.random = () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296
                })
                await page.goto(before ? "http://127.0.0.1:7510" : process.env.PREVIEW_URL || "http://127.0.0.1:7509")
                await page.evaluate(async () => {
                    const { EventBus } = await import("/src/game/tools/EventBus.ts")
                    EventBus.on("game-ready", (s) => (window.s = s))
                    window.bus = EventBus
                })
                await page.getByRole("button", { name: /Nova Masmorra/i }).click()
                await page.locator("#arena-store").waitFor()
                if (!bench) await page.evaluate(() => window.resumeClock())
                await page.mouse.move(5, 5)
                if (i)
                    await page.evaluate(async ({i, bench}) => {
                        const { arenas } = await import("/src/game/systems/Arena/ArenaPresets.ts")
                        await new Promise((resolve) => {
                            bus.once("game-ready", scene => {
                                if (bench) scene.events.once('create', () => scene.sys.pause())
                                resolve(true)
                            })
                            s.applyArena(arenas[i], true)
                        })
                    }, {i, bench})
                await page.waitForTimeout(650)
                const ms = await page.evaluate((theme) => {
                    const start = performance.now()
                    if (theme !== "before") s.applyArenaTheme({ theme, seed: 42 })
                    return performance.now() - start
                }, theme)
                if (bench) {
                    const result = await benchmark(page, theme)
                    const reference = results.before ?? results['dark-dungeon']
                    if (reference) {
                        assert.deepEqual(result.units, reference.units)
                        assert.deepEqual(result.combat, reference.combat)
                    }
                    results[theme] = result
                    console.log(theme, result.renderer, result.frame, result.histogram, result.load)
                    await page.close()
                    continue
                }
                const shot = async (label) => {
                    await page.waitForTimeout(350)
                    await page.screenshot({ path: `${name}-${label}.jpg`, quality: 92 })
                }
                if (!videoPass) {
                    for (const preset of ["low", "high", "normal"]) {
                        await page.evaluate((p) => s.graphicsQuality.setPreset(p), preset)
                        if (i === 2 && !before) await shot(preset)
                    }
                    for (const [width, height] of [
                        [390, 844],
                        [844, 390],
                        [1280, 720],
                    ]) {
                        await page.setViewportSize({ width, height })
                        if (width !== 1280 && !before) await shot(width)
                    }
                }
                await page.waitForTimeout(600)
                if (videoPass) {
                    await page.evaluate(() => s.requestStartRound())
                    await page.waitForTimeout(4500)
                    const video = page.video()
                    await page.close()
                    fs.renameSync(await video.path(), name + ".webm")
                    continue
                }
                await page.evaluate(() => s.performanceMonitor.enable())
                await page.waitForTimeout(1800)
                const sample = () =>
                    page.evaluate(() => ({
                        state: s.state,
                        units: [s.playerTeam, s.enemyTeam].map((t) => t.getChildren().map((c) => c.name)),
                        ...s.performanceMonitor.capture(),
                    }))
                const idle = await sample()
                await page.evaluate(() => s.performanceMonitor.disable())
                await shot("idle")
                await page.evaluate(() => {
                    s.requestStartRound()
                    s.performanceMonitor.enable()
                })
                // Let the transition out of the store and the screenshot readback finish.
                await page.waitForTimeout(350)
                await page.evaluate(() => s.performanceMonitor.resetFrameWindow())
                await page.waitForTimeout(2000)
                const fight = await sample()
                await page.evaluate(() => s.performanceMonitor.disable())
                await shot("fight")
                fs.writeFileSync(name + ".json", JSON.stringify({ ms, idle, fight }, null, 2))
                console.log(name, fight.state)
                await page.close()
            }
        if (bench) fs.writeFileSync(`bench-${webgl ? 'webgl' : 'canvas'}.json`, JSON.stringify(results, null, 2) + '\n')
    } finally {
        await browser.close()
    }
}
module.exports = { benchmark }
if (require.main === module) run()
