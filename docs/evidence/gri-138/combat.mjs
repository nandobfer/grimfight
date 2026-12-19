import { chromium } from "playwright"
import { writeFileSync } from "node:fs"

const [, , label, mode] = process.argv
const browser = await chromium.launch({
    args: mode === "canvas" ? ["--disable-webgl"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
})
try {
    const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
    page.setDefaultTimeout(300000)
    page.on("pageerror", console.error)
    await page.addInitScript(() => {
        performance.setResourceTimingBufferSize(8000)
        Object.defineProperty(Object.prototype, "removeCanvas", {
            configurable: true,
            set(value) {
                Object.defineProperty(this, "removeCanvas", { value, writable: true, configurable: true })
                if (this.scene && this.textures && this.anims) window.game = this
            },
        })
    })
    await page.goto("http://127.0.0.1:17738")
    await page.getByRole("button", { name: "Nova Masmorra" }).evaluate((button) => button.click())
    await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam)
    const { frames, ...data } = await page.evaluate(
        async ({ label, mode }) => {
            game.loop.sleep()
            const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
            const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
            const { themes } = await import("/src/game/systems/Arena/ArenaThemeRegistry.ts")
            const P = (await import(performance.getEntriesByType("resource").find((r) => r.name.includes("/phaser.js?")).name)).default
            const s = game.scene.getScene("Game"),
                key = "clover-dark-cleave",
                texture = s.textures.get(key)
            if (!!game.renderer.gl !== (mode !== "canvas") || texture.has("dark-cleave-0") !== (label === "after"))
                throw Error("renderer or revision")
            const theme = themes[mode === "canvas" ? 0 : 1].id
            s.applyArenaTheme({ theme, seed: 138 })
            const { x, y } = s.arena
            s.camera.setZoom(1).centerOn(x, y)
            for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
            s.playerTeam.maxBoardWith = () => 5
            const units = ["clover", "clover", "megumin", "zairon", "skeleton", "skeleton", "armored_skeleton"].map((name, i) => {
                const u = i < 4 ? CharacterRegistry.create(name, s, String(i)) : MonsterRegistry.create(name, s)
                ;(i < 4 ? s.playerTeam : s.enemyTeam).add(u)
                u.refreshStats()
                return u
            })
            s.roundFlow.start()
            const [a, b, m, z, first, middle, last] = units
            const minion = MonsterRegistry.create("skeleton", s)
            s.enemyTeam.minions.add(minion)
            minion.refreshStats()
            units.push(minion)
            let seed = 138,
                step = 0,
                clock = Date.now(),
                time = performance.now(),
                start = -1,
                round = 0
            Date.now = () => clock
            Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
            P.Math.RND.sow(["138"])
            s.physics.world.setFPS(60)
            s.physics.world._elapsed = 0
            const frames = [],
                events = [],
                flight = [],
                shots = [],
                pixels = [],
                casts = [],
                ends = [],
                visual = []
            const canvas = document.createElement("canvas"),
                ctx = canvas.getContext("2d", { willReadFrequently: true })
            canvas.width = 512
            canvas.height = 560
            let bounds
            if (label === "before") {
                ctx.drawImage(texture.getSourceImage(), 0, 0)
                const rgba = ctx.getImageData(0, 0, 64, 80).data
                const points = Array.from({ length: 5120 }, (_, i) => i).filter((i) => rgba[4 * i + 3])
                const xs = points.map((i) => i % 64)
                bounds = [Math.min(...xs), Math.floor(points[0] / 64), Math.max(...xs), Math.floor(points.at(-1) / 64)]
            }
            function place(n) {
                const line =
                    n === 1
                        ? [
                              [0, 175],
                              [120, 175],
                              [170, 100],
                              [-160, 100],
                              [0, 65],
                              [0, -75],
                              [0, -150],
                              [0, -5],
                          ]
                        : n === 2
                          ? [
                                [-155, 165],
                                [155, 160],
                                [175, 80],
                                [-175, 80],
                                [-80, 86],
                                [40, -34],
                                [105, -99],
                                [-20, 26],
                            ]
                          : [
                                [-180, 0],
                                [180, 0],
                                [155, 115],
                                [-155, 115],
                                [-75, 0],
                                [65, 0],
                                [145, 0],
                                [-5, 0],
                            ]
                units.forEach((u, i) => {
                    u.stopMoving()
                    u.body.reset(x + line[i][0], y + line[i][1])
                    u.target = last
                })
            }
            place(1)
            s.graphicsQuality.setPreset(mode === "webgl" ? "normal" : "low")
            units.forEach((u, i) => {
                u.withTargetUpdate = u.newTarget = () => {}
                u.maxHealth = u.health = 5000
                if (u !== a) u.manaLocked = true
                const take = u.takeDamage.bind(u)
                u.takeDamage = (...args) => {
                    const hp = u.health,
                        result = take(...args)
                    events.push([step, i, units.indexOf(args[1]), args[5], args[0], args[3], hp - u.health, u.active])
                    return result
                }
            })
            const begin = a.startCastingAbility.bind(a),
                cast = a.castAbility.bind(a)
            a.startCastingAbility = () => {
                if (s.state !== "fighting" || a.mana !== a.maxMana) throw Error("invalid cast")
                start = step
                round++
                casts.push([step, a.mana, a.maxMana])
                begin()
            }
            a.castAbility = () => {
                casts.at(-1).push(a.mana)
                return cast()
            }
            const add = s.projectiles.add.bind(s.projectiles)
            s.projectiles.add = (p) => {
                if (p.texture.key === key) {
                    const id = shots.push(p) - 1
                    p.once("destroy", () => ends.push([step, id, p.x, p.y]))
                }
                return add(p)
            }
            const dt = 1000 / 60,
                render = game.scene.render.bind(game.scene)
            game.scene.render = (...args) => {
                if (start >= 0 && step - start < 55) render(...args)
            }
            const capture = () => {
                ctx.drawImage(game.canvas, -128, -104)
                return ctx.getImageData(0, 0, 512, 560).data
            }
            for (; step < 2400; step++) {
                const age = step - start
                if (round === 1 && age === 60) {
                    place(2)
                    if (mode === "webgl") {
                        s.graphicsQuality.setPreset("high")
                        s.graphicsQuality.lightBudget.setLimit(0)
                    }
                }
                if (round === 2) {
                    if (age === 2) {
                        b.castAbility()
                        m.landAttack()
                    }
                    if (age === 9) {
                        z.landAttack()
                        m.castAbility()
                    }
                    if (age === 20) s.setGameSpeed(2)
                    if (age === 34) place(3)
                }
                if (round === 3 && age === 5) a.die()
                clock += dt
                game.step((time += dt), dt)
                const live = shots.filter((p) => p.active)
                for (const p of live) {
                    const body = p.body
                    flight.push([
                        step,
                        shots.indexOf(p),
                        p.x,
                        p.y,
                        p.rotation,
                        body.x - p.x,
                        body.y - p.y,
                        body.width,
                        body.center.x - p.x,
                        body.center.y - p.y,
                        p.owner.mana,
                    ])
                    if (!p.visible || !p.alpha) throw Error("invisible")
                    if (!visual.some((v) => v[0] === p.frame.name))
                        visual.push([
                            p.frame.name,
                            p.displayWidth,
                            p.displayHeight,
                            p.originX,
                            p.originY,
                            p.scaleX,
                            body.radius,
                            body.offset.x,
                            body.offset.y,
                        ])
                }
                if (round && step - start < 55) {
                    const original = capture()
                    frames.push([round, step - start, canvas.toDataURL().split(",")[1]])
                    for (const [, i] of events.filter((e) => e[0] === step && e[2] === 0 && e[3] === "Dark Cleave")) {
                        const p = live
                                .filter((p) => p.owner === a)
                                .sort(
                                    (p, q) =>
                                        Math.hypot(p.x - units[i].x, p.y - units[i].y + 14) -
                                        Math.hypot(q.x - units[i].x, q.y - units[i].y + 14),
                                )[0],
                            u = units[i]
                        if (!p) throw Error("missing wave")
                        p.visible = false
                        game.renderer.preRender()
                        render(game.renderer)
                        game.renderer.postRender()
                        p.visible = true
                        const hidden = capture(),
                            cx = Math.round(u.x - x + 256),
                            cy = Math.round(u.y - y + 266)
                        let count = 0
                        for (let j = cy - 32; j < cy + 32; j++)
                            for (let k = cx - 32; k < cx + 32; k++) {
                                const q = 4 * (j * 512 + k)
                                if ([0, 1, 2].some((c) => original[q + c] !== hidden[q + c])) count++
                            }
                        pixels.push([step, i, count])
                    }
                }
                if (round === 3 && age === 8) break
            }
            if (round !== 3 || shots.length < 4 || shots.some((p) => p.active))
                throw Error(JSON.stringify({ round, casts, ends, events, mana: a.mana }))
            const requests = performance
                .getEntriesByType("resource")
                .map((r) => new URL(r.name).pathname)
                .filter((p) => p.includes("/rig/dark-cleave."))
            return {
                id: `138-${mode}-${label}`,
                theme,
                bounds,
                visual,
                casts,
                events,
                ends,
                flight,
                pixels,
                frames,
                requests,
                rng: [seed, P.Math.RND.state()],
            }
        },
        { label, mode },
    )
    const path = `/out/${label}-${mode}`
    writeFileSync(path + ".json", JSON.stringify(data))
    frames.forEach(([n, i, f]) => writeFileSync(`${path}-${n}-${i}.png`, Buffer.from(f, "base64")))
    console.log(data.bounds, data.visual[0], data.flight.slice(0, 2), data.casts, data.pixels, data.ends)
} finally {
    await browser.close()
}
