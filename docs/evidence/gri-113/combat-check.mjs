import { chromium } from "playwright"
import { writeFileSync } from "node:fs"
const label = process.argv[2]
const edges = label === "edges"
const review = label === "review"
const browser = await chromium.launch({
    args: process.argv[3] === "webgl" ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : ["--disable-webgl"],
})
const results = {},
    metrics = {}
for (const mode of edges || review ? [label] : ["isolated", "chain", "combat", "unlit"]) {
    const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
    page.setDefaultTimeout(120000)
    const requests = []
    page.on("pageerror", console.error)
    page.on("request", (r) => {
        if (/particles\/.*lightning/.test(r.url())) requests.push(new URL(r.url()).pathname)
    })
    await page.addInitScript(() => {
        performance.setResourceTimingBufferSize(5000)
        Object.defineProperty(Object.prototype, "removeCanvas", {
            configurable: true,
            set(value) {
                Object.defineProperty(this, "removeCanvas", { value, configurable: true, writable: true })
                if (this.scene && this.textures && this.anims) window.game = this
            },
        })
    })
    await page.goto(`http://localhost:${label === "before" ? 7414 : 7413}/`)
    await page.getByRole("button", { name: "Nova Masmorra" }).click()
    await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam)
    const { data, images, perf } = await page.evaluate(async (mode) => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const { LightningBolt } = await import("/src/game/objects/Projectile/Lightningbolt.ts")
        const { EdnoSpectralShield } = await import("/src/game/fx/EdnoSpectralShield.ts")
        const Phaser =
            window.Phaser ?? (await import(performance.getEntriesByType("resource").find((x) => x.name.includes("/phaser.js?")).name)).default
        game.loop.sleep()
        const s = game.scene.getScene("Game"),
            multi = mode === "combat" || mode === "unlit"
        s.graphicsQuality.setPreset(mode === "unlit" ? "low" : "normal")
        for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
        Phaser.Math.RND.sow(["113"])
        let seed = 113
        Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
        const positions = [
            [270, 330],
            [330, 222],
            [450, 216],
            [520, 330],
            [400, 380],
        ]
        const spawn = (team, u, pos) => {
            team.add(u)
            u.refreshStats()
            u.body.reset(...pos)
            return u
        }
        const allies = (multi ? ["statikk", "statikk", "megumin"] : [mode === "review" ? "rodolfo" : "statikk"]).map((name, i) =>
            spawn(s.playerTeam, CharacterRegistry.create(name, s, "unit" + i), [270 + i * 120, 510]),
        )
        const foes = positions
            .slice(0, mode === "isolated" || mode === "review" ? 1 : 5)
            .map((pos) => spawn(s.enemyTeam, MonsterRegistry.create("skeleton", s), pos))
        s.requestStartRound()
        allies.forEach((u, i) => u.body.reset(270 + i * 120, 510))
        foes.forEach((u, i) => u.body.reset(...positions[i]))
        s.forEachCombatant((u) => {
            u.selfUpdate = u.update = () => {}
            u.stopMoving()
            u.health = u.maxHealth = 50000
            u.armor = 0
        })
        s.physics.world.setFPS(60)
        s.physics.world._elapsed = 0
        const data = { events: [], flight: [] },
            images = {},
            costs = []
        const perf = { renderer: game.renderer.type === Phaser.CANVAS ? "Canvas" : "WebGL", peak: 0, lights: 0, rgba: 0 }
        for (const key of game.textures.getTextureKeys().filter((k) => k.includes("lightning")))
            for (const src of game.textures.get(key).source) perf.rgba += src.width * src.height * 4
        let t = performance.now(),
            frame = 0
        const tick = () => game.step((t += 1000 / 60), 1000 / 60)
        const c = document.createElement("canvas")
        function capture(id, x = 180, y = 150, w = 420, h = 420) {
            c.width = w
            c.height = h
            c.getContext("2d").drawImage(game.canvas, x, y, w, h, 0, 0, w, h)
            ;(images[id] ??= []).push(c.toDataURL().split(",")[1])
        }
        const bounds = (b) => [b.body.width, b.body.height, b.body.x - b.x, b.body.y - b.y].map((v) => +v.toFixed(6))
        foes.forEach((u, i) => {
            const take = u.takeDamage.bind(u)
            u.takeDamage = (...args) => {
                const hp = u.health,
                    loss = take(...args)
                data.events.push([frame, allies.indexOf(args[1]), i, args[2], hp - u.health])
                return loss
            }
        })
        if (mode === "review") {
            const { lightningVisuals } = await import("/src/game/fx/visual/EffectVisualRegistry.ts")
            const { RODOLFO_OUTCOME_BANDS } = await import("/src/game/creature/classes/RodolfoDestiny.ts")
            const check = (ok, msg) => {
                if (!ok) throw Error(msg)
            }
            const [caster] = allies,
                [target] = foes
            const make = () => new LightningBolt(s, 300, 400, caster, 10, 5).fireAtAngle(0, 300, 400)
            const hitKey = lightningVisuals.lightninghit.textureKey
            const hits = () => s.children.list.filter((o) => o.active && o.visible && o.texture?.key === hitKey)
            caster.body.reset(300, 384)
            target.body.reset(468, 384)
            tick()
            caster.target = target
            caster.rollDestiny = () => RODOLFO_OUTCOME_BANDS.chain.min
            const previous = new Set(s.perRoundFx.getChildren())
            caster.castAbility()
            const [hit] = hits()
            check(hits().length === 1 && hit.x === target.x && hit.y === target.y, `missing or duplicate ${hitKey}`)
            check(data.events.length === 1 && data.events[0][3] === "lightning" && data.events[0][4] > 0, "expected real chain damage")
            tick()
            const graphic = s.perRoundFx.getChildren().find((o) => !previous.has(o) && o.type === "Graphics" && o.visible && o.commandBuffer.length)
            check(graphic, "Rodolfo's own chain missing")
            data.rodolfo = { contact: hit.texture.key, x: hit.x, y: hit.y, chain: graphic.type }
            for (let i = 0; i < 60; i++) game.headlessStep((t += 10), 10)
            check(hits().length === 0, "chain impact did not expire")

            // Measure the actual Phaser AnimationState, not a mock completion event.
            const clip = (key) => s.textures.get(key).customData.clips.play
            const flight = clip(lightningVisuals.lightningbolt.textureKey),
                contact = clip(hitKey)
            data.cadence = []
            for (const [initial, next] of [
                [1, 1],
                [2, 2],
                [1, 2],
                [2, 1],
            ]) {
                s.setManualGameSpeed(initial)
                const bolt = make()
                bolt.body.stop()
                const flash = s.onHitFx("lightning", 300, 400)
                const step = 5,
                    changeAt = 50
                let end,
                    loop,
                    elapsed = 0,
                    scaled = 0,
                    last = 1
                flash.once("animationcomplete", () => {
                    end = elapsed
                })
                while (scaled < flight.duration + 20) {
                    if (elapsed === changeAt) s.setManualGameSpeed(next)
                    scaled += (elapsed < changeAt ? initial : next) * step
                    elapsed += step
                    game.headlessStep((t += step), step)
                    const index = bolt.anims.currentFrame.index
                    if (index < last) loop = elapsed
                    last = index
                    for (const [sprite, spec] of [
                        [bolt, flight],
                        [flash, contact],
                    ]) {
                        if (!sprite.active) continue
                        const expected = (scaled * spec.fps) / 1000
                        const actual = sprite.anims.currentFrame.index - 1 + (sprite === bolt && loop ? spec.count : 0)
                        check(
                            expected - actual >= -1e-6 && expected - actual <= 1.000001,
                            `wrong cadence: ${initial}->${next} at ${elapsed}: ${actual}/${expected}`,
                        )
                    }
                }
                const due = (ms) => changeAt + (ms - changeAt * initial) / next
                check(!flash.active && Math.abs(end - due(contact.duration)) <= step, `impact ended at ${end}`)
                check(Math.abs(loop - due(flight.duration)) <= step, `flight loop at ${loop}`)
                data.cadence.push({ initial, next, changeAt, end, loop })
                bolt.destroy()
            }
            s.setManualGameSpeed(1)
            data.turns = []
            for (const [x, y] of [
                [400, 380],
                [220, 330],
            ]) {
                const bolt = make()
                const from = { x: 270, y: 330 }
                bolt.fireAtAngle(-Math.PI / 2, 270, 420)
                for (let i = 0; i < 5; i++) tick()
                bolt.nextFire({ x, y }, from)
                const distance = Math.hypot(x - from.x, y - from.y)
                for (let i = 0; i < Math.floor(distance / (bolt.speed / 60)); i++) {
                    tick()
                    const travel = Math.hypot(bolt.x - from.x, bolt.y - from.y)
                    const left = bolt.isCropped ? bolt._crop.x : bolt.frame.x
                    const tail = (bolt.displayOriginX - left) * bolt.scaleX
                    check(tail <= travel + 1e-6 && tail >= Math.min(60, travel) - 1, `tail ${tail} vs ${travel}`)
                    check(bolt.body.width === 8.96 && bolt.body.height === 4.48, "crop altered body")
                    data.turns.push({ x, y, travel, tail })
                }
                bolt.destroy()
            }
            return { data, images, perf }
        }
        if (mode === "edges") {
            const owner = allies[0]
            const rob = CharacterRegistry.create("robilton", s, "pull")
            const make = (angle) => new LightningBolt(s, 300, 400, owner, 10, 5).fireAtAngle(angle, 300, 400)
            const check = (value, message) => {
                if (!value) throw Error(message)
            }
            data.renderer = perf.renderer
            s.graphicsQuality.setPreset("high")
            const shot = make(0)
            shot.body.stop()
            tick()
            const b = shot.body
            const probe = s.add.zone(0, 0, 1, 1)
            s.physics.add.existing(probe)
            data.overlaps = []
            for (const x of [b.left, b.center.x, b.right])
                for (const y of [b.top, b.center.y, b.bottom]) {
                    if (x === b.center.x && y === b.center.y) continue
                    for (const sign of [-1, 1]) {
                        probe.body.reset(x + sign * Math.sign(x - b.center.x), y + sign * Math.sign(y - b.center.y))
                        const overlaps = s.physics.overlap(probe, shot)
                        check(overlaps === sign < 0, "contact outside bounds")
                        data.overlaps.push([probe.x, probe.y, overlaps])
                    }
                }
            probe.destroy()
            shot.destroy()
            const curve = make(0)
            rob.pullProjectilesToBlackHole(300, 500, 500, 100)
            tick()
            const v = curve.body.velocity
            data.pull = [curve.rotation, v.x, v.y]
            check(v.y !== 0 && Math.abs(curve.rotation - Math.atan2(v.y, v.x)) < 1e-6, "pull orientation")
            curve.destroy()
            foes.forEach((u, i) => u.body.reset(300 + i * 47, 315))
            foes[0].body.setVelocityX(12)
            const bolt = make(-Math.PI / 2)
            for (frame = 0; frame < 24 && bolt.active; frame++) {
                if (frame === 2) {
                    s.setManualGameSpeed(2)
                    s.graphicsQuality.setPreset("normal")
                }
                if (frame === 4) {
                    s.setManualGameSpeed(1)
                    s.graphicsQuality.setPreset("low")
                }
                tick()
                data.flight.push([frame, bolt.x, bolt.y, bolt.active])
            }
            check(data.events.length === 5 && !bolt.active, "moving group")
            const active = make(0)
            const hit = s.onHitFx("lightning", 310, 410)
            s.disposeRoundResources()
            s.clearFloor()
            check(!active.active && !hit.active, "clear floor")
            return { data, images, perf }
        }
        for (let i = 0; i < 20; i++) tick()
        // Real frame intervals in a separate, capture-free replay.
        const intervals = []
        let previous
        for (let i = 0; i < 80; i++) {
            const now = await new Promise(requestAnimationFrame)
            if (previous) intervals.push(now - previous)
            previous = now
            if (i === 4) allies.forEach((u, j) => new LightningBolt(s, u.x, u.y, u, 10, 5).fire(foes[[0, 3, 2][j]]))
            tick()
        }
        perf.fps = (1000 * intervals.length) / intervals.reduce((a, b) => a + b)
        perf.p95FrameMs = intervals.sort((a, b) => a - b)[Math.floor(intervals.length * 0.95)]
        for (let i = 0; i < 60; i++) tick()
        s.physics.world._elapsed = 0
        allies.forEach((u, i) => {
            u.body.reset(270 + i * 120, 510)
            // Give each attacker a separate repeatable roll stream, independent of ambient particles.
            const calculate = u.calculateDamage.bind(u)
            let roll = 113 + i
            u.calculateDamage = (...args) => {
                const previous = Math.random
                Math.random = () => (roll = (Math.imul(roll, 1664525) + 1013904223) >>> 0) / 4294967296
                try {
                    return calculate(...args)
                } finally {
                    Math.random = previous
                }
            }
        })
        foes.forEach((u, i) => u.body.reset(...positions[i]))
        Phaser.Math.RND.sow(["113-combat"])
        seed = 113
        data.events = []
        for (; frame < 165; frame++) {
            if ([4, 54, 104].includes(frame))
                allies.forEach((u, i) => {
                    u.target = foes[[0, 3, 2][i]]
                    u.landAttack()
                })
            const begin = performance.now()
            tick()
            costs.push(performance.now() - begin)
            const fx = s.children.list.filter((u) => u.active && u.texture?.key.includes("lightning"))
            perf.peak = Math.max(perf.peak, fx.length)
            perf.lights = Math.max(perf.lights, s.lights.lights.length)
            for (const b of fx)
                if (b.body?.velocity && b.owner)
                    data.flight.push([frame, allies.indexOf(b.owner), b.x, b.y, b.body.velocity.x, b.body.velocity.y, ...bounds(b)])
            if (frame % 2 === 0) capture(mode)
        }
        costs.sort((a, b) => a - b)
        perf.meanStepMs = costs.reduce((a, b) => a + b) / costs.length
        perf.p95StepMs = costs[Math.floor(costs.length * 0.95)]
        if (mode === "isolated") {
            const make = (a) => new LightningBolt(s, 300, 400, allies[0], 10, 1).fireAtAngle(a, 300, 400)
            const shot = make(0)
            // Freeze a fully extended segment for the isolated loop and bounds views.
            shot.fireAtAngle(0, 200, 400)
            shot.body.reset(300, 400)
            shot.body.stop()
            for (let i = 0; i < 54; i++) {
                tick()
                if (i % 2 === 0) capture("loop", 188, 350, 164, 100)
            }
            data.bounds = bounds(shot)
            const b = shot.body,
                box = s.add.graphics().setDepth(9999)
            box.lineStyle(1, 0x00ff88).strokeRect(b.x, b.y, b.width, b.height)
            tick()
            capture("bounds", 188, 350, 164, 100)
            box.destroy()
            shot.destroy()
            const wall = make(Math.PI)
            for (let i = 0; i < 60 && wall.active; i++) tick()
            data.wall = [wall.active, wall.x]
            foes[0].body.reset(420, 400)
            foes[0].facing = "left"
            new EdnoSpectralShield(foes[0], 1, () => {})
            const shield = make(0),
                hp = foes[0].health
            for (let i = 0; i < 30 && shield.active; i++) tick()
            data.shield = [shield.active, shield.x, hp - foes[0].health]
        }
        s.gameOver(false)
        perf.remaining = s.children.list.filter((u) => u.active && u.texture?.key.includes("lightning")).length
        return { data, images, perf }
    }, mode)
    results[mode] = data
    metrics[mode] = { ...perf, requests }
    if (edges) writeFileSync(`edges-${perf.renderer.toLowerCase()}.json`, JSON.stringify(results) + "\n")
    if (review) writeFileSync(`review-${perf.renderer.toLowerCase()}.json`, JSON.stringify(data, null, 2) + "\n")
    console.log(mode, data.bounds, data.events.length, data.flight.length, data.shield, perf)
    for (const [id, frames] of Object.entries(images))
        frames.forEach((png, i) => writeFileSync(`${label}-${id}-${i}.png`, Buffer.from(png, "base64")))
    await page.close()
}
if (!edges && !review)
    for (const [id, value] of Object.entries({ combat: results, performance: metrics }))
        writeFileSync(`${id}-${label}.json`, JSON.stringify(value) + "\n")
await browser.close()
