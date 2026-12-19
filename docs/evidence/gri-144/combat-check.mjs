import { chromium } from "playwright"
import { writeFileSync } from "node:fs"
const [, , label, mode] = process.argv
const browser = await chromium.launch({
    args: mode === "canvas" ? ["--disable-webgl"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
})
try {
    const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
    page.setDefaultTimeout(240000)
    page.on("pageerror", console.error)
    await page.addInitScript(() =>
        Object.defineProperty(Object.prototype, "removeCanvas", {
            configurable: true,
            set(value) {
                Object.defineProperty(this, "removeCanvas", { value, writable: true, configurable: true })
                if (this.scene && this.anims && this.textures) {
                    window.game = this
                    const render = this.scene.render.bind(this.scene)
                    this.scene.render = (...args) => {
                        if (window.draw) render(...args)
                    }
                }
            },
        }),
    )
    await page.goto("http://127.0.0.1:18144/")
    await page.getByRole("button", { name: "Nova Masmorra" }).click()
    await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam)
    const { frames, ...data } = await page.evaluate(
        async ({ mode, label }) => {
            game.loop.sleep()
            const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
            const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
            const P = (await import(performance.getEntriesByType("resource").find((x) => x.name.includes("/phaser.js?")).name)).default
            const s = game.scene.getScene("Game")
            if (!!game.renderer.gl !== (mode === "webgl") || s.textures.exists("fx-rokmora-star") !== (label !== "before"))
                throw Error("revision/renderer")
            for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
            const units = ["rokmora", "helyna", "dranho", "skeleton"].map((name, i) => {
                const u = i < 3 ? CharacterRegistry.create(name, s, String(i)) : MonsterRegistry.create(name, s)
                ;(i < 3 ? s.playerTeam : s.enemyTeam).add(u)
                u.refreshStats()
                return u
            })
            s.roundFlow.start()
            const [rock, ally, far, target] = units,
                frames = [],
                events = [],
                seen = new Set(),
                flights = []
            let step = 0,
                time = performance.now(),
                clock = Date.now(),
                peak = 0,
                lights = 0,
                seed = 144
            Date.now = () => clock
            P.Math.RND.sow(["144"])
            Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
            s.physics.world.setFPS(60)
            s.physics.world._elapsed = 0
            units.forEach((u, i) => {
                u.stopMoving()
                u.selfUpdate = u.withTargetUpdate = u.newTarget = () => {}
                if (i) u.update = () => {}
                u.body.reset(
                    ...[
                        [370, 429],
                        [465, 402],
                        [552, 445],
                        [370, 235],
                    ][i],
                )
                u.updateDepth()
                u.maxHealth = 5000
                u.health = i === 3 ? 5000 : 1900
                u.target = target
                for (const key of ["heal", "takeDamage", "gainShield"]) {
                    const fn = u[key].bind(u)
                    u[key] = (...args) => {
                        events.push([step, i, key, args[0], args[2] ?? args[1]?.source])
                        return fn(...args)
                    }
                }
            })
            if (label === "checks") {
                const { checkCombat } = await import("/__tests__/game-fx/Rokmora.browser.mjs")
                const other = MonsterRegistry.create("skeleton", s)
                s.enemyTeam.add(other)
                other.refreshStats()
                other.stopMoving()
                other.update = () => {}
                other.body.reset(620, 235)
                const tick = () => {
                    clock += 20
                    game.step((time += 20), 20)
                }
                return { frames, ...checkCombat({ scene: s, rock, target, other, tick }) }
            }
            const launch = rock.launchArcherStarProjectile.bind(rock)
            rock.launchArcherStarProjectile = (u, x, y, size) => {
                events.push([step, "launch", x, y])
                launch(u, x, y, size)
            }
            const canvas = document.createElement("canvas")
            canvas.width = 420
            canvas.height = 408
            for (; step < 582; step++) {
                if ([24, 150, 174, 552].includes(step)) rock.landAttack()
                if ([224, 280, 325].includes(step)) rock.takeDamage(80, target, "normal", false, true, "Attack")
                if (step === 421) ally.landAttack()
                if (step === 564) {
                    s.changeState("idle")
                    s.disposeRoundResources()
                }
                window.draw = step % (mode === "canvas" ? 3 : 12) === 0
                clock += 1000 / 60
                game.step((time += 1000 / 60), 1000 / 60)
                const fx = s.children.list.filter((o) => o.active && o.texture?.key?.startsWith("fx-rokmora"))
                for (const o of fx) if (o.visible) seen.add(o.texture.key)
                const star = fx.find((o) => o.texture.key === "fx-rokmora-star-flight")
                if (star) {
                    const zone = s.perRoundFx.getChildren().find((o) => o instanceof P.GameObjects.Zone && o.body?.isCircle)
                    if (!zone || Math.hypot(star.x - zone.body.center.x, star.y - zone.body.center.y) > 0.001)
                        throw Error("flight offset")
                    flights.push([step, star.x, star.y, zone.body.radius])
                }
                peak = Math.max(peak, fx.length)
                lights = Math.max(lights, s.lights.lights.length)
                if (step >= 564 && fx.some((o) => /wave|flight/.test(o.texture.key))) throw Error("cleanup")
                if (window.draw) {
                    canvas.getContext("2d").drawImage(game.canvas, -174, -190)
                    frames.push(canvas.toDataURL().split(",")[1])
                }
            }
            return { events, frames, peak, lights, seen: [...seen], flights }
        },
        { mode, label },
    )
    const base = `/out/${label}-${mode}`
    frames.forEach((frame, i) => writeFileSync(`${base}-${i}.png`, Buffer.from(frame, "base64")))
    writeFileSync(`${base}.json`, JSON.stringify(data))
    console.log(data)
} finally {
    await browser.close()
}
