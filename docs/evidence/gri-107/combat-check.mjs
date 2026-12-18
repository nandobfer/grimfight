import { chromium } from "playwright"
import { writeFileSync } from "node:fs"
const label = process.argv[2] || "after"
const mode = process.argv[3]
const hardware = mode === "hardware"
const browser = await chromium.launch(hardware
    ? { headless: process.env.GRI_HEADLESS === "1", args: ["--enable-gpu", "--disable-software-rasterizer"] }
    : { args: mode === "webgl" ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : ["--disable-webgl"] })
let webglStatus
if (hardware) {
    const session = await browser.newBrowserCDPSession()
    const { gpu } = await session.send("SystemInfo.getInfo")
    await session.detach()
    webglStatus = gpu.featureStatus?.webgl
    if (!/^enabled(?:_on|_force)?$/.test(webglStatus)) {
        await browser.close()
        throw Error(`Hardware WebGL unavailable: ${webglStatus}`)
    }
}
const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
page.on("pageerror", console.error)
const requests = []
page.on("request", (r) => {
    if (/particles\/(rig|fire|explosion)/.test(r.url())) requests.push(r.url())
})
await page.addInitScript(() => {
    Object.defineProperty(Object.prototype, "removeCanvas", {
        configurable: true,
        set(value) {
            Object.defineProperty(this, "removeCanvas", { value, writable: true, configurable: true })
            if (this.scene && this.textures && this.anims) window.game = this
        },
    })
})
await page.goto(`http://127.0.0.1:${label === "before" ? 7318 : 7317}/`)
await page.getByRole("button", { name: "Nova Masmorra" }).click()
await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam)
await page.evaluate(async () => {
    const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
    const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
    const s = (window.s = game.scene.getScene("Game"))
    window.Phaser = (await import(performance.getEntriesByType("resource").find((x) => x.name.includes("/phaser.js?")).name)).default
    Phaser.Math.RND.sow(["107"])
    for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
    for (let i = 0; i < 6; i++) {
        const ally = i < 2,
            u = ally ? CharacterRegistry.create("megumin", s, "mage" + i) : MonsterRegistry.create("skeleton", s)
        ;(ally ? s.playerTeam : s.enemyTeam).add(u)
        u.refreshStats()
        u.body.reset(ally ? 280 + i * 200 : 295 + (i - 2) * 55, ally ? 530 : 290)
    }
    s.performanceMonitor.setEnabled(true)
    window.start = () => {
        s.requestStartRound()
        s.forEachCombatant((u) => {
            u.health = u.maxHealth = 50000
            if (u.name === "megumin") u.attackSpeed = 1.6
        })
    }
})
if (mode === "edge") {
    await page.waitForTimeout(2200)
    const cases = await page.evaluate(() => {
        game.loop.sleep()
        start()
        const mage = s.playerTeam.getChildren()[0],
            [target, early, late] = s.enemyTeam.getChildren()
        s.forEachCombatant((u) => {
            u.update = () => {}
            u.selfUpdate = () => {}
            u.stopMoving()
        })
        let time = performance.now()
        Phaser.Math.RND.sow(["edge"])
        let seed = 107
        Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
        return [
            [20, 30],
            [1000 / 60, 35],
            [25, 24],
        ].map(([delta, last], index) => {
            // Discard the fractional physics step left by real-time scene preparation.
            s.physics.world._elapsed = 0
            const tick = () => game.step((time += delta), delta)
            target.body.reset(400, 320 + 80 * index)
            early.body.reset(180, 281)
            late.body.reset(180, 381)
            tick()
            mage.target = target
            mage.castAbility()
            const fx = s.children.list.find((u) => u.texture?.key === "explosion")
            const results = []
            for (let step = 1; step <= last + 1; step++) {
                if (step < last) {
                    tick()
                    continue
                }
                const u = step === last ? early : late
                const edge = fx.body.left
                u.body.reset(edge - 60, fx.body.center.y)
                u.body.reset(u.x + edge - u.body.right - 0.5, u.y + fx.body.center.y - u.body.center.y)
                u.body.setVelocityX(90)
                const before = u.body.right - edge,
                    hp = u.health
                const original = u.takeDamage
                let hit = false,
                    shown = false
                u.takeDamage = function (...args) {
                    const old = new Set(s.children.list.filter((o) => o.visible))
                    const result = original.apply(this, args)
                    const fresh = s.children.list.filter((o) => !old.has(o) && o.visible && o.alpha && o.scaleX && o.scaleY)
                    hit = fresh.some((o) => o.texture?.key === "fx-firehit" && o.x === u.x && o.y === u.y)
                    const text = fresh.find((o) => o.front && o.back && Math.abs(o.x - u.x) <= 2 && o.y === u.y - 18)
                    shown = [text?.front, text?.back].every(
                        (o) => o?.visible && o.alpha && o.scaleX && o.scaleY && o.text === String(Math.round(hp - u.health)),
                    )
                    return result
                }
                tick()
                u.takeDamage = original
                const after = u.body.right - edge,
                    loss = hp - u.health
                results.push({ step, before, after, loss, hit: !!hit, shown })
                if (!(before < 0 && after > 0) || (step === last ? !(loss > 0 && hit && shown) : loss || hit || shown))
                    throw Error(JSON.stringify({ delta, results }))
                u.body.stop()
            }
            for (let i = 0; i < 60; i++) tick()
            return { delta, results }
        })
    })
    writeFileSync(`/out/edge-${label}.json`, JSON.stringify(cases, null, 2))
    console.log(cases)
    await browser.close()
    process.exit(0)
}
if (mode === "probes") {
    const probes = await page.evaluate(async () => {
        const { Fireball } = await import("/src/game/objects/Projectile/Fireball.ts")
        const { EdnoSpectralShield } = await import("/src/game/fx/EdnoSpectralShield.ts")
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        game.loop.sleep()
        start()
        const m = s.playerTeam.getChildren()[0],
            target = s.enemyTeam.getChildren()[0]
        s.forEachCombatant((u) => {
            u.update = () => {}
            u.stopMoving()
        })
        const rob = CharacterRegistry.create("robilton", s, "pull"),
            dragon = CharacterRegistry.create("banguela", s, "flame")
        let t = performance.now()
        const tick = () => game.step((t += 1000 / 60), 1000 / 60)
        const make = (angle) => new Fireball(s, 300, 400, m).fireAtAngle(angle, 300, 400)
        const result = { angles: [], bounds: [], images: {} }
        const snap = (key) => {
            result.images[key] = game.canvas.toDataURL().split(",")[1]
        }
        tick()
        for (let i = 0; i < 8; i++) {
            const angle = (i * Math.PI) / 4,
                shot = make(angle)
            tick()
            result.angles.push([shot.x, shot.y, shot.rotation, shot.body.velocity.x, shot.body.velocity.y])
            shot.destroy()
        }
        const curve = make(0)
        rob.pullProjectilesToBlackHole(300, 500, 500, 100)
        tick()
        result.pull = [curve.rotation, curve.body.velocity.x, curve.body.velocity.y]
        curve.destroy()
        const loop = make(0)
        loop.body.stop()
        for (let i = 0; i < 55; i++) {
            tick()
            if (i >= 44 && i < 52) snap("loop" + i)
        }
        loop.destroy()
        const wall = make(Math.PI)
        for (let i = 0; i < 80 && wall.active; i++) tick()
        result.wall = [wall.active, wall.x]
        target.body.reset(420, 400)
        target.facing = "left"
        new EdnoSpectralShield(target, 1, () => {})
        const shield = make(0)
        const hp = target.health
        for (let i = 0; i < 30 && shield.active; i++) tick()
        result.shield = [shield.active, shield.x, hp - target.health]
        target.body.reset(350, 320)
        m.target = target
        m.castAbility()
        tick()
        const exp = s.children.list.find((u) => u.texture?.key === "explosion"),
            body = exp.body
        const zone = s.add.zone(0, 0, 1, 1)
        s.physics.add.existing(zone)
        for (const x of [body.left, body.center.x, body.right])
            for (const y of [body.top, body.center.y, body.bottom]) {
                for (const sign of [1, -1]) {
                    zone.body.reset(x + sign * Math.sign(x - body.center.x), y + sign * Math.sign(y - body.center.y))
                    result.bounds.push([zone.body.x, zone.body.y, s.physics.overlap(zone, exp)])
                }
            }
        zone.destroy()
        const box = s.add.graphics().setDepth(50000)
        box.lineStyle(1, 0x00ff88).strokeRect(body.x, body.y, body.width, body.height)
        for (let i = 0; i < 9; i++) tick()
        snap("bounds")
        box.destroy()
        dragon.x = 480
        dragon.y = 460
        dragon.target = target
        dragon.abilityPower = 100
        dragon.castAbility()
        tick()
        snap("orbs")
        result.orbs = s.children.list
            .filter((u) => u.texture?.key === "fx-torch")
            .map((u) => [u.originX, u.originY, u.displayWidth, u.displayHeight, u.rotation])
        s.resetFloor()
        tick()
        result.left = s.children.list.filter((u) => ["fx-fireball", "fx-firehit", "explosion"].includes(u.texture?.key)).length
        return result
    })
    for (const [name, x] of Object.entries(probes.images)) writeFileSync(`/pw/${label}-${name}.png`, Buffer.from(x, "base64"))
    delete probes.images
    writeFileSync(`/out/probes-${label}.json`, JSON.stringify(probes, null, 2))
    console.log(probes)
    await browser.close()
    process.exit(0)
}
await page.waitForTimeout(2200)
if (mode === "canvas" || mode === "webgl" || hardware) {
    const perf = await page.evaluate(async (mode) => {
        const gl = game.renderer.gl
        const ext = gl?.getExtension("WEBGL_debug_renderer_info")
        const monitor = s.performanceMonitor
        const idle = monitor.capture()
        if (!!gl !== (mode !== "canvas") || idle.graphicsPreset !== "normal") throw Error("Unexpected renderer or preset")
        const gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null
        if (mode === "hardware" && (!gpu || /swiftshader|llvmpipe|softpipe|software|basic render|\bwarp\b|lavapipe/i.test(gpu)))
            throw Error(`Hardware WebGL not confirmed on the game canvas: ${gpu}`)
        start()
        const mages = s.playerTeam.getChildren(),
            enemies = s.enemyTeam.getChildren()
        s.forEachCombatant((u) => {
            u.update = () => {}
            u.stopMoving()
        })
        Phaser.Math.RND.sow(["107-load"])
        let seed = 107
        Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
        for (const [i, m] of mages.entries()) {
            const x = 280 + i * 200
            m.body.reset(x, 530)
            m.target = enemies[i * 2]
            m.target.body.reset(x, 290)
            enemies[i * 2 + 1].body.reset(x - 42, 251)
        }
        const keys = ["fx-fireball", "fx-firehit", "explosion"]
        const windows = []
        // Drive identical combat time per rendered frame. Keep TimeStep.rawDelta (wall time)
        // untouched: the monitor must see slow frames, including WebGL backpressure.
        const previous = game.loop.callback
        // Keep PhysicsRateController sampling real display cadence, but lock its
        // Arcade output for this replay, including warm-up and the first shot.
        const world = s.physics.world
        const setFPS = world.setFPS
        const originalHz = world.fps
        const simulationHz = 60
        world.setFPS(simulationHz)
        world._elapsed = 0
        world.setFPS = () => world
        let time = performance.now(),
            step = 0,
            window,
            seen
        await new Promise((resolve, reject) => {
            game.loop.callback = () => {
                if (mode === "hardware" && (document.hidden || gl.isContextLost())) {
                    game.loop.callback = previous
                    return reject(Error("Invalid hardware capture: hidden tab or lost WebGL context"))
                }
                const frame = step % 120,
                    cycle = Math.floor(step / 120)
                if (!frame) {
                    monitor.resetFrameWindow()
                    seen = new WeakSet()
                    window = { events: [], counts: [0, 0, 0], peaks: [0, 0, 0], simultaneous: 0, lights: 0 }
                }
                const pair = cycle === 1 ? [mages[0]] : mages
                if (frame === 4 || frame === 26) for (const m of pair) m.landAttack()
                if (frame === 46) for (const m of pair) m.castAbility()
                previous((time += 1000 / simulationHz), 1000 / simulationHz)
                if (world.fps !== simulationHz) return reject(Error(`Unexpected Arcade rate: ${world.fps}`))
                const active = [0, 0, 0]
                for (const sprite of s.children.list) {
                    const i = keys.indexOf(sprite.texture?.key)
                    if (i < 0 || !sprite.visible || !sprite.active) continue
                    active[i]++
                    if (!seen.has(sprite)) {
                        seen.add(sprite)
                        window.counts[i]++
                        window.events.push([frame, keys[i], sprite.x, sprite.y])
                    }
                }
                active.forEach((n, i) => (window.peaks[i] = Math.max(window.peaks[i], n)))
                window.simultaneous = Math.max(window.simultaneous, active[0] + active[1] + active[2])
                window.lights = Math.max(window.lights, s.graphicsQuality.lightBudget.inUse)
                if (frame === 119 && cycle) windows.push({ ...window, metrics: monitor.capture() })
                if (++step === 360) {
                    game.loop.callback = previous
                    resolve()
                }
            }
        }).finally(() => {
            game.loop.callback = previous
            world.setFPS = setFPS
            world.setFPS(originalHz)
        })
        if (windows.some((w) => w.metrics.frame.samples !== 120 || w.counts.some((n) => !n) || !!w.lights !== !!gl))
            throw Error(JSON.stringify(windows.map((w) => [w.counts, w.lights, w.metrics.frame.samples])))
        return {
            browser: navigator.userAgent,
            dpr: devicePixelRatio,
            renderer: game.renderer.type,
            gpu,
            canvas: [game.canvas.width, game.canvas.height],
            keys,
            idle,
            combat: windows[0],
            burst: windows[1],
        }
    }, mode)
    if (hardware) perf.webglStatus = webglStatus
    const prefix = hardware ? "performance-hardware-" : mode === "canvas" ? "performance-" : "performance-webgl-"
    writeFileSync(`${process.env.GRI_OUTPUT || "/out"}/${prefix}${label}.json`, JSON.stringify(perf, null, 2))
    console.log(mode, label, perf.gpu, perf.combat.counts, perf.burst.counts, perf.burst.lights, perf.burst.metrics.frame.fps)
    await browser.close()
    process.exit(0)
}
await page.evaluate(() => start())
await page.waitForTimeout(6500)
const { data, images } = await page.evaluate(() => {
    game.loop.sleep()
    s.resetFloor()
    Phaser.Math.RND.sow(["107"])
    let seed = 107
    Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    start()
    const [m, n] = s.playerTeam.getChildren(),
        enemies = s.enemyTeam.getChildren(),
        target = enemies[0]
    s.forEachCombatant((u) => {
        u.selfUpdate = () => {}
        u.stopMoving()
    })
    m.body.reset(300, 565)
    n.body.reset(500, 530)
    enemies.forEach((u, i) =>
        u.body.reset(
            ...[
                [300, 210],
                [251, 195],
                [440, 236],
                [480, 242],
            ][i],
        ),
    )
    m.target = target
    n.target = enemies[2]
    let t = performance.now(),
        step = 0
    const data = { events: [], bounds: {}, overlap: [], hits: [] },
        images = []
    const c = document.createElement("canvas")
    c.width = 384
    c.height = 480
    const tick = () => {
        game.step((t += 1000 / 60), 1000 / 60)
        step++
    }
    tick()
    m.landAttack()
    n.landAttack()
    for (const u of enemies) {
        const damage = u.takeDamage.bind(u)
        u.takeDamage = (...args) => {
            const hp = u.health,
                old = new Set(s.children.list.filter((x) => x.visible)),
                result = damage(...args)
            const fresh = s.children.list.filter((x) => !old.has(x) && x.visible && x.alpha > 0 && x.scaleX > 0 && x.scaleY > 0)
            const fx = fresh.find((x) => x.texture?.key === "fx-firehit" && x.x === u.x && x.y === u.y)
            const number = fresh.find((x) => x.front && x.back && Math.abs(x.x - u.x) <= 2 && x.y === u.y - 18)
            const layers = [number?.front, number?.back]
            if (
                !fx ||
                !(hp > u.health) ||
                layers.some((x) => !x?.visible || !x.alpha || !x.scaleX || !x.scaleY || x.text !== String(Math.round(hp - u.health)))
            )
                throw Error(`Missing rendered hit at ${step}: ${hp - u.health}, ${!!fx}, ${number?.front.text}`)
            data.hits.push({
                step,
                index: enemies.indexOf(u),
                damage: hp - u.health,
                text: layers.map((x) => x.text),
                fx: [fx.x, fx.y, fx.visible, fx.alpha],
            })
            return result
        }
    }
    while (step < 135) {
        if (step === 67) {
            m.castAbility()
            n.castAbility()
        }
        tick()
        for (const u of s.children.list) {
            const key = u.texture?.key
            if (!["fx-fireball", "fx-firehit", "explosion"].includes(key)) continue
            const b = u.body
            if (!data.bounds[key])
                data.bounds[key] = {
                    step,
                    size: [b.width, b.height],
                    offset: [b.offset.x, b.offset.y],
                    relative: [b.x - u.x, b.y - u.y],
                    origin: [u.originX, u.originY],
                    frames: u.anims.currentAnim.frames.length,
                    rate: u.anims.currentAnim.frameRate,
                }
            if (key === "explosion" && u.x === 300 && u.colliders.length) data.overlap.push(step)
            if (key === "fx-fireball" && u.x === 300) data.events.push([step, u.x, u.y, u.rotation, u.visible, u.alpha])
        }
        if (step % 2 === 0) {
            c.getContext("2d").drawImage(game.canvas, -180, -115)
            images.push(c.toDataURL().split(",")[1])
        }
    }
    return { data, images }
})
writeFileSync(`/out/combat-${label}.json`, JSON.stringify({ ...data, requests }, null, 2))
images.forEach((x, i) => writeFileSync(`/pw/${label}-${i}.png`, Buffer.from(x, "base64")))
console.log(data.bounds, data.hits, data.overlap)
await browser.close()
