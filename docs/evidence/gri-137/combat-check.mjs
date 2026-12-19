import { chromium } from "playwright"
import { writeFileSync } from "node:fs"

const [, , label, mode] = process.argv
const browser = await chromium.launch({
    args: mode === "canvas" ? ["--disable-webgl"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
})
try {
    const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
    page.on("pageerror", console.error)
    page.setDefaultTimeout(300000)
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
    await page.goto("http://localhost:17737")
    await page.getByRole("button", { name: "Nova Masmorra" }).evaluate((button) => button.click())
    await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam)
    const { frames, ...data } = await page.evaluate(
        async ({ label, mode }) => {
            game.loop.sleep()
            const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
            const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
            // Vite may append a hot-update timestamp. Instrument the exact module in the scene.
            const loaded = performance.getEntriesByType("resource").find((x) => x.name.includes("/fx/IagoWhirlwindFx.ts"))
            const { IagoWhirlwindFx } = await import(loaded.name)
            const { WindRazor } = await import("/src/game/objects/Projectile/WindRazor.ts")
            const P = (await import(performance.getEntriesByType("resource").find((x) => x.name.includes("/phaser.js?")).name)).default
            const s = game.scene.getScene("Game"),
                after = label === "after",
                key = "fx-iago-whirlwind"
            if (!!game.renderer.gl !== (mode === "webgl") || s.textures.exists(key) !== after) throw Error("renderer or revision")
            if (mode === "webgl") s.applyArenaTheme({ theme: "celestial-temple", seed: 42 })
            s.graphicsQuality.setPreset(mode === "canvas" ? "low" : "normal")
            for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
            s.playerTeam.maxBoardWith = () => 5
            const units = ["iago", "iago", "megumin", "chichi", ...Array(4).fill("skeleton")].map((name, i) => {
                const u = i < 4 ? CharacterRegistry.create(name, s, String(i)) : MonsterRegistry.create(name, s)
                const team = i < 4 ? s.playerTeam : s.enemyTeam
                team.add(u)
                u.refreshStats()
                return u
            })
            s.roundFlow.start()
            let seed = 137,
                clock = Date.now(),
                time = performance.now(),
                step = 0
            Date.now = () => clock
            Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
            P.Math.RND.sow(["137"])
            s.physics.world.setFPS(60)
            s.physics.world._elapsed = 0
            const events = [],
                flight = [],
                frames = [],
                storms = [],
                ends = [],
                rolls = [],
                clips = []
            const between = P.Math.Between
            P.Math.Between = (min, max) => {
                const value = max === 20 ? 20 : between(min, max)
                rolls.push([step, min, max, value])
                return value
            }
            const [a, b, mage, chi, ...foes] = units
            units.forEach((u, i) => {
                u.update = () => {}
                u.stopMoving()
                u.maxHealth = u.health = 10000
                const hit = u.takeDamage.bind(u)
                u.takeDamage = (...args) => {
                    const hp = u.health,
                        result = hit(...args)
                    events.push([step, i, args[5], args[2], args[0], args[3], result, hp - u.health])
                    return result
                }
            })
            const proto = IagoWhirlwindFx.prototype,
                damage = proto.damageEnemies
            proto.damageEnemies = function () {
                if (!storms.includes(this)) {
                    const id = storms.push(this) - 1
                    ;(this.sprite ?? this.graphic).once("destroy", () => ends.push([step, id]))
                }
                flight.push([step, storms.indexOf(this), this.x, this.y, this.travelled])
                if (after) {
                    const p = this.sprite
                    if (p.x !== this.x || p.y !== this.y || p.rotation || p.body) throw Error("offset or physics")
                    clips.push([step, p.frame.name, !!this.light])
                }
                return damage.call(this)
            }
            const canvas = document.createElement("canvas"),
                ctx = canvas.getContext("2d")
            canvas.width = 420
            canvas.height = 340
            const dt = 1000 / 60,
                render = game.scene.render.bind(game.scene)
            game.scene.render = (...args) => {
                if (step % 3 === 0) render(...args)
            }
            const place = (u, x, y) => {
                u.body.reset(x, y)
                u.boardX = x
                u.boardY = y
            }
            const directions = [0, Math.PI, -Math.PI / 2, -Math.PI / 4, Math.PI / 4, 0]
            for (const [index, angle] of directions.entries()) {
                const dx = Math.cos(angle),
                    dy = Math.sin(angle),
                    mixed = index === 5
                const move = (u, d, n = 0) => place(u, 384 + d * dx - n * dy, 385 + d * dy + n * dx)
                move(a, -140)
                move(b, -140, mixed ? 68 : 225)
                move(mage, -110, mixed ? -82 : 260)
                move(chi, -150, mixed ? 120 : 290)
                foes.forEach((u, i) => move(u, [-84, 0, 84, 42][i], i === 3 ? 27 : 0))
                a.target = foes[0]
                a.landAttack()
                if (storms.length !== index + 1) throw Error("launch missing: " + loaded.name)
                if (mixed) {
                    if (mode === "webgl") s.graphicsQuality.setPreset("high")
                    b.target = foes[3]
                    b.landAttack()
                    mage.target = foes[2]
                    mage.landAttack()
                    mage.castAbility()
                    new WindRazor(s, chi.x, chi.y, chi).fireAtAngle(-0.4)
                }
                for (let k = 0; k < 60; k++, step++) {
                    if (mixed && k === 12) {
                        a.die()
                        s.setGameSpeed(2)
                    }
                    clock += dt
                    game.step((time += dt), dt)
                    if (step % 3 === 0) {
                        ctx.drawImage(game.canvas, -174, -215)
                        if (index === 1) {
                            for (const storm of storms.filter((x) => !x.cleaned)) {
                                const p = s.camera.matrix.transformPoint(storm.x - s.camera.scrollX, storm.y - s.camera.scrollY)
                                ctx.strokeStyle = "#ff44d4"
                                ctx.beginPath()
                                ctx.arc(p.x - 174, p.y - 215, 26 * s.camera.zoom, 0, Math.PI * 2)
                                ctx.stroke()
                                for (const u of foes) {
                                    const q = s.camera.matrix.transformPoint(u.x - s.camera.scrollX, u.y - s.camera.scrollY)
                                    ctx.fillStyle = "#ff44d4"
                                    ctx.fillRect(q.x - 176, q.y - 217, 4, 4)
                                }
                            }
                        }
                        frames.push(canvas.toDataURL().split(",")[1])
                    }
                }
                s.disposeRoundResources()
                if (storms.some((x) => !x.cleaned || x.light || x.lightTween)) throw Error("cleanup")
            }
            const requests = performance
                .getEntriesByType("resource")
                .map((x) => new URL(x.name).pathname)
                .filter((x) => x.includes("/particles/rig/iago-"))
            return { events, flight, frames, rolls, ends, clips, requests }
        },
        { label, mode },
    )
    const path = `/out/${label}-${mode}`
    writeFileSync(path + ".json", JSON.stringify(data))
    frames.forEach((f, i) => writeFileSync(`${path}-${i}.png`, Buffer.from(f, "base64")))
    console.log(
        mode,
        data.ends,
        data.events.filter((e) => e[2] === "Steel Tempest").map((e) => e.slice(0, 2)),
    )
} finally {
    await browser.close()
}
