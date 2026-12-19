import { chromium } from "playwright"
import { writeFileSync } from "node:fs"
const [label, mode, scenario = "capture"] = process.argv.slice(2)
const id = `${label}-${mode}-${scenario}`
const browser = await chromium.launch({
    args: mode === "webgl" ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : ["--disable-webgl"],
})
try {
    const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
    page.on("pageerror", console.error)
    await page.addInitScript(() => {
        performance.setResourceTimingBufferSize(8000)
        Object.defineProperty(Object.prototype, "removeCanvas", {
            configurable: true,
            set(value) {
                Object.defineProperty(this, "removeCanvas", { value, writable: true, configurable: true })
                if (this.scene && this.anims && this.textures) window.game = this
            },
        })
    })
    page.setDefaultTimeout(240000)
    await page.goto(`http://127.0.0.1:${label === "before" ? 17842 : 17841}`)
    await page.getByRole("button", { name: "Nova Masmorra" }).evaluate((b) => b.click())
    await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam)
    const { frames, ...data } = await page.evaluate(
        async ({ label, mode, scenario }) => {
            game.loop.sleep()
            const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
            const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
            const P = (await import(performance.getEntriesByType("resource").find((x) => x.name.includes("/phaser.js?")).name)).default
            const s = game.scene.getScene("Game"),
                capture = scenario === "capture",
                multi = scenario !== "single"
            if (!!game.renderer.gl !== (mode === "webgl") || s.textures.exists("fx-antonio-egg") !== (label === "after"))
                throw Error("revision or renderer")
            if (mode === "webgl") s.applyArenaTheme({ theme: "frozen-cathedral", seed: 42 })
            if (mode === "temple") s.applyArenaTheme({ theme: "celestial-temple", seed: 42 })
            s.graphicsQuality.setPreset(mode === "canvas" ? "low" : "normal")
            for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
            const units = ["antonio", "antonio", "megumin", "zombie", "skeleton"].map((name, i) => {
                const u = i < 3 ? CharacterRegistry.create(name, s, String(i)) : MonsterRegistry.create(name, s)
                ;(i < 3 ? s.playerTeam : s.enemyTeam).add(u)
                u.refreshStats()
                return u
            })
            s.roundFlow.start()
            const [a, b, mage, z, k] = units,
                events = [],
                flight = [],
                frames = [],
                peaks = { ants: 0, sprites: 0, lights: 0, tweens: 0, listeners: 0 }
            let seed = 141,
                clock = Date.now(),
                time = performance.now(),
                step = 0
            Date.now = () => clock
            Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
            P.Math.RND.sow(["141"])
            s.physics.world.setFPS(60)
            s.physics.world._elapsed = 0
            const hits = new Set(),
                onHit = s.onHitFx.bind(s)
            let text, contact
            if (capture) {
                for (const { prototype } of [P.GameObjects.Text, P.GameObjects.BitmapText]) {
                    const set = prototype.setText
                    prototype.setText = function (value) {
                        const result = set.call(this, value)
                        if (this.parentContainer?.front === this) text = this.text
                        return result
                    }
                }
                s.onHitFx = (...args) => {
                    const result = onHit(...args)
                    if (args[0] === "poison") contact = result
                    return result
                }
            }
            units.forEach((u, i) => {
                u.withTargetUpdate = u.newTarget = () => {}
                u.stopMoving()
                u.body.reset(
                    ...[
                        [310, 450],
                        [454, 450],
                        [395, 510],
                        [273, 360],
                        [487, 360],
                    ][i]
                )
                u.target = i === 1 ? k : z
                if (i >= 3) {
                    u.maxHealth = u.health = 100000
                    u.manaLocked = true
                }
                if (i === 0 || i === 1) {
                    u.health /= 2
                    const start = u.startCastingAbility.bind(u),
                        spawn = u.spawnAnts.bind(u)
                    u.startCastingAbility = () => {
                        events.push([step, i, "mana", u.mana, u.maxMana])
                        start()
                    }
                    u.spawnAnts = (target, n) => {
                        spawn(target, n)
                        events.push([step, i, "birth", u.health, u.mana, u.antlings.slice(-n).map((v) => [v.x, v.y, v.angle])])
                    }
                }
                const hit = u.takeDamage.bind(u)
                u.takeDamage = (...args) => {
                    text = contact = undefined
                    const hp = u.health,
                        result = hit(...args)
                    events.push([step, i, args[5], args[2], args[3], result, hp - u.health])
                    if (capture && args[2] === "poison") {
                        if (!contact || hits.has(contact) || Number(text) !== Math.round(result))
                            throw Error(`contact or damage text ${step}: ${text}, ${result}`)
                        hits.add(contact)
                        events.push([step, i, "contact", text, contact.texture.key, units.indexOf(args[1])])
                    }
                    return result
                }
            })
            if (!multi) b.manaLocked = true
            b.critChance = 100
            b.critDamageMultiplier = 4
            z.setVelocityX(32)
            k.setVelocityX(-24)
            const canvas = document.createElement("canvas"),
                ctx = canvas.getContext("2d")
            canvas.width = 384
            canvas.height = 240
            const dt = 1000 / 60,
                render = game.scene.render.bind(game.scene)
            if (capture)
                game.scene.render = (...args) => {
                    if (step % 4 === 0) render(...args)
                }
            let last = performance.now()
            for (; step < 305; step++) {
                if (!capture) {
                    await new Promise(requestAnimationFrame)
                    game.loop.rawDelta = performance.now() - last
                    last = performance.now()
                    if (step === 30) s.performanceMonitor.enable()
                }
                if ([4, 31, 58, 85, 112].includes(step)) {
                    a.landAttack()
                    if (multi) b.landAttack()
                    events.push([step, "eggs", a.eggs.get(z)?.eggs, b.eggs.get(k)?.eggs])
                }
                if (step === 80) mage.landAttack()
                if (step === 126) {
                    z.setVelocityX(-48)
                    if (mode === "webgl") s.graphicsQuality.setPreset("high")
                }
                if (step === 155) s.setGameSpeed(2)
                if (step === 230) k.die()
                clock += dt
                game.step((time += dt), dt)
                const ants = [...a.antlings, ...b.antlings]
                if (capture && ants.length) flight.push([step, ants.map((v) => [v.x, v.y, v.angle])])
                peaks.ants = Math.max(peaks.ants, ants.length)
                peaks.sprites = Math.max(peaks.sprites, s.children.list.filter((o) => o.texture?.key.startsWith("fx-antonio-")).length)
                peaks.lights = Math.max(peaks.lights, s.lights.lights.length)
                peaks.listeners = Math.max(peaks.listeners, s.events.listenerCount("postupdate"))
                peaks.tweens = Math.max(peaks.tweens, s.tweens.getTweens().length)
                if (capture && step % 4 === 0) {
                    ctx.drawImage(game.canvas, -192, -266)
                    frames.push(canvas.toDataURL().split(",")[1])
                }
            }
            const stats = capture ? null : s.performanceMonitor.capture()
            s.changeState("idle")
            s.disposeRoundResources()
            const residue = s.children.list.filter((o) => o.texture?.key.startsWith("fx-antonio-")).length
            if (residue || !peaks.ants || !events.some((e) => e[3] === "poison")) throw Error("incomplete combat")
            return { frames, events, flight, peaks, seed: [seed, P.Math.RND.state()], residue, stats }
        },
        { label, mode, scenario }
    )
    frames.forEach((f, i) => writeFileSync(`${id}-${i}.png`, Buffer.from(f, "base64")))
    writeFileSync(`${id}.json`, JSON.stringify({ id, ...data }))
    console.log(
        id,
        data.peaks,
        data.events.filter((e) => e[2] === "mana")
    )
} finally {
    await browser.close()
}
