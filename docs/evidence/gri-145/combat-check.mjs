import { chromium } from "playwright"
import { writeFileSync } from "node:fs"

const [, , label, mode, variant] = process.argv
const browser = await chromium.launch({
    args: mode === "canvas" ? ["--disable-webgl"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
})
try {
    const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
    page.on("pageerror", console.error)
    page.setDefaultTimeout(360000)
    await page.addInitScript(() => {
        performance.setResourceTimingBufferSize(8000)
        Object.defineProperty(Object.prototype, "removeCanvas", {
            configurable: true,
            set(value) {
                Object.defineProperty(this, "removeCanvas", { value, writable: true, configurable: true })
                if (this.scene && this.anims && this.textures) {
                    window.game = this
                    // Skip the unmeasured loading screens on software WebGL.
                    const render = this.scene.render.bind(this.scene)
                    this.scene.render = (...args) => {
                        if (window.capturing) render(...args)
                    }
                }
            },
        })
    })
    await page.goto(label === "before" ? "http://localhost:17145" : "http://localhost:17146")
    await page.getByRole("button", { name: "Nova Masmorra" }).click()
    await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam)
    const { frames, ...data } = await page.evaluate(
        async ({ label, mode, variant }) => {
            game.loop.sleep()
            window.capturing = true
            const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
            const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
            const P = (await import(performance.getEntriesByType("resource").find((x) => x.name.includes("/phaser.js?")).name)).default
            const s = game.scene.getScene("Game")
            if (!!game.renderer.gl !== (mode === "webgl") || s.textures.exists("fx-robilton-black-hole") !== (label === "after"))
                throw Error("renderer/revision")
            if (mode === "canvas") s.applyArenaTheme({ theme: "celestial-temple", seed: 42 })
            s.graphicsQuality.setPreset("high")
            let seed = 145,
                step = 0,
                now = performance.now(),
                clock = Date.now()
            Date.now = () => clock
            Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
            P.Math.RND.sow(["145"])
            for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
            s.playerTeam.maxBoardWith = () => 6
            const names = ["robilton", "megumin", "robilton", "skeleton", "skeleton", "skeleton", "skeleton"]
            const positions = [
                [360, 465],
                [205, 375],
                [510, 450],
                [365, 300],
                [419, 290],
                [315, 260],
                [530, 245],
            ]
            const units = names.map((name, i) => {
                const u = i < 3 ? CharacterRegistry.create(name, s, String(i)) : MonsterRegistry.create(name, s)
                ;(i < 3 ? s.playerTeam : s.enemyTeam).add(u)
                u.refreshStats()
                return u
            })
            s.roundFlow.start()
            // Software rendering cadence must not change the simulated Arcade step.
            s.physicsRate?.dispose()
            s.physics.world.setFPS(60)
            s.physics.world._elapsed = 0
            const [d, m, ally, a, b] = units,
                frames = [],
                samples = [],
                events = [],
                casts = [],
                motion = [],
                timings = [],
                objects = new Set()
            units.forEach((u, i) => {
                if (i !== 0 && i !== 2) u.update = () => u.updateCharUi()
                u.stopMoving()
                u.body.reset(...positions[i])
                u.health = u.maxHealth = 1e5
                u.target = a
                if (i === 0 || i === 2) {
                    u.target = i ? units[6] : a
                    u.attackSpeed *= i ? 2 : 1
                    u.manaPerSecond = u.maxMana / (i ? 4 : 3)
                    const cast = u.startCastingAbility.bind(u)
                    u.startCastingAbility = () => {
                        const mana = u.mana
                        cast()
                        casts.push([step, i, mana, u.maxMana, u.mana, u.attackSpeed])
                    }
                }
                const hit = u.takeDamage.bind(u)
                u.takeDamage = (...args) => {
                    const hp = u.health,
                        result = hit(...args)
                    events.push([step, i, args[0], args[2], args[5], hp - u.health])
                    return result
                }
            })
            const crop = document.createElement("canvas")
            crop.width = 480
            crop.height = 384
            const dt = 1000 / 60
            let impact, finished
            const bodies = [],
                bursts = [],
                changes = []
            const activeBursts = new Map()
            const speed = (factor) => {
                s.setManualGameSpeed(factor)
                changes.push([step, factor])
            }
            const detonate = d.detonateNeutronStar.bind(d)
            d.detonateNeutronStar = (...args) => {
                impact ??= step
                detonate(...args)
            }
            for (; step < 500; step++) {
                if (variant === "speed") {
                    if ([115, 147, 186].includes(step)) speed(2)
                    if ([122, 151, 191].includes(step)) speed(1)
                    if (step === 132) {
                        s.scene.pause()
                        const paused = s.combatClock.nowMs
                        game.step((now += dt), dt)
                        if (paused !== s.combatClock.nowMs) throw Error("combat advanced during pause")
                        s.scene.resume()
                    }
                }
                if (step === 40) b.setVelocityX(-15)
                if (impact !== undefined) {
                    const age = step - impact
                    if (age === 1) {
                        m.landAttack()
                        m.castAbility()
                    }
                    if (age === 22) s.graphicsQuality.setPreset("low")
                    if (age === 36) s.graphicsQuality.setPreset("normal")
                    if (age === 62) speed(2)
                    if (age > 65 && d.casting && !finished) finished = step + 9
                    if (step === finished) d.die()
                    if (step === finished + 36) {
                        s.changeState("idle")
                        s.disposeRoundResources()
                    }
                }
                clock += dt
                const start = performance.now()
                window.capturing = step % 4 === 0
                game.step((now += dt), dt)
                if (s.physics.world.fps !== 60) throw Error("unexpected physics rate")
                const elapsed = performance.now() - start
                if (step >= 60 && step < 236 && window.capturing) timings.push(elapsed)
                const parts = s.children.list.filter((o) => o.texture?.key?.startsWith("fx-robilton-"))
                parts.forEach((o) => objects.add(o))
                for (const part of parts) {
                    if (!part.texture.key.endsWith("explosion") || activeBursts.has(part)) continue
                    const record = { step, start: s.combatClock.nowMs, speed: s.anims.globalTimeScale, frame: part.frame.name }
                    bursts.push(record)
                    activeBursts.set(part, record)
                    part.once("destroy", () => {
                        record.end = s.combatClock.nowMs
                        record.endStep = step
                        record.idle = s.state === "idle"
                    })
                }
                const zones = s.perRoundFx.getChildren().filter((o) => o.type === "Zone" && o.body)
                const shots = s.projectiles.getChildren()
                motion.push([
                    step,
                    ...[...zones, ...shots].map((o) => [o.x, o.y, o.body.velocity.x, o.body.velocity.y]),
                    ...units.slice(3).map((u) => [u.x, u.y, d.gravityOrbs.get(u)?.stacks || 0]),
                ])
                if (step % 4 === 0) {
                    samples.push([
                        step,
                        d.casting,
                        ally.casting,
                        d.x,
                        d.y,
                        ally.x,
                        a.x,
                        b.x,
                        b.y,
                        parts.filter((o) => o.visible).length,
                        objects.size,
                    ])
                    crop.getContext("2d").drawImage(game.canvas, -144, -160)
                    frames.push(crop.toDataURL().split(",")[1])
                    if (zones.length) {
                        const ctx = crop.getContext("2d")
                        ctx.strokeStyle = "#00ff99"
                        for (const { body } of zones) {
                            ctx.beginPath()
                            ctx.arc(body.center.x - 144, body.center.y - 160, body.radius, 0, 2 * Math.PI)
                            ctx.stroke()
                        }
                        bodies.push(crop.toDataURL().split(",")[1])
                    }
                }
                if (step > finished + 38) break
            }
            console.log(impact, finished, casts)
            if (!finished) throw Error("missing interruption")
            return {
                motion,
                casts,
                impact,
                finished,
                bursts,
                revision: label === "before" ? "5cc7035c" : "GRI-145 on fda22552",
                mode,
                presets: [
                    [0, "high"],
                    [impact + 22, "low"],
                    [impact + 36, "normal"],
                ],
                speed: [[0, 1], ...changes],
                frames,
                bodies,
                events,
                samples,
                positions,
                names,
                seed: 145,
                rng: P.Math.RND.state(),
                timings,
                remaining: [...objects].filter((o) => o.scene).length,
                roundObjects: s.perRoundFx.getChildren().map((o) => o.texture?.key ?? o.type),
            }
        },
        { label, mode, variant },
    )
    const base = `/out/${label}-${mode}${variant ? "-" + variant : ""}`
    data.bodies.forEach((image, i) => writeFileSync(`${base}-body-${i}.png`, Buffer.from(image, "base64")))
    data.bodies = data.bodies.length
    frames.forEach((image, i) => writeFileSync(`${base}-${i}.png`, Buffer.from(image, "base64")))
    writeFileSync(`${base}.json`, JSON.stringify({ id: `${label}-${mode}-${Date.now()}`, ...data }))
    console.log(data.casts, data.remaining, data.roundObjects)
} finally {
    await browser.close()
}
