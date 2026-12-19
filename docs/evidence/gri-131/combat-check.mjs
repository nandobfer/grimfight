import { chromium } from "playwright"
import { writeFileSync } from "node:fs"

const label = process.argv[2]
for (const mode of process.argv.slice(3)) {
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
                        const render = this.scene.render.bind(this.scene)
                        this.scene.render = (...args) => {
                            if (window.draw) render(...args)
                        }
                    }
                },
            })
        })
        await page.goto(label === "before" ? "http://localhost:18130" : "http://localhost:18131")
        await page.getByRole("button", { name: "Nova Masmorra" }).evaluate((el) => el.click())
        await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam)
        const { frames, ...data } = await page.evaluate(
            async ({ mode, label }) => {
                game.loop.sleep()
                const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
                const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
                const P = (await import(performance.getEntriesByType("resource").find((x) => x.name.includes("/phaser.js?")).name)).default
                const s = game.scene.getScene("Game")
                if (!!game.renderer.gl !== (mode === "webgl") || s.textures.exists("fx-ragnaros-lava") !== (label === "after"))
                    throw Error("renderer or revision")
                s.graphicsQuality.setPreset(mode === "canvas" ? "low" : "normal")
                for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
                s.playerTeam.maxBoardWith = () => 5
                const units = Array.from({ length: 7 }, (_, i) => {
                    const u = i < 2 ? CharacterRegistry.create("ragnaros", s, String(i)) : MonsterRegistry.create("skeleton", s)
                    ;(i < 2 ? s.playerTeam : s.enemyTeam).add(u)
                    u.refreshStats()
                    return u
                })
                s.roundFlow.start()
                let seed = 131,
                    now = Date.now(),
                    time = performance.now(),
                    step = 0,
                    peak = 0
                Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
                Date.now = () => now
                P.Math.RND.sow(["131"])
                s.physics.world.setFPS(60)
                s.physics.world._elapsed = 0
                const events = [],
                    frames = [],
                    [a, b, right, up] = units
                units.forEach((u, i) => {
                    u.body.reset(
                        ...[
                            [220, 420],
                            [510, 440],
                            [365, 406],
                            [510, 310],
                            [320, 344],
                            [296, 306],
                            [404, 406],
                        ][i],
                    )
                    u.maxHealth = u.health = 10000
                    u.stopMoving()
                    u.critChance = 0
                    u.withTargetUpdate = () => {}
                    u.newTarget = () => {}
                    u.target = i < 2 ? right : a
                    u.regenMana = () => {}
                    u.on("cast", () => events.push([step, "cast", i, units.indexOf(u.target)]))
                    const take = u.takeDamage.bind(u)
                    u.takeDamage = (...args) => {
                        const result = take(...args)
                        events.push([step, args[2], i, units.indexOf(args[1]), result])
                        return result
                    }
                })
                const canvas = document.createElement("canvas")
                canvas.width = 440
                canvas.height = 300
                const ctx = canvas.getContext("2d")
                const sprites = () => s.children.list.filter((o) => o.texture?.key.startsWith("fx-ragnaros"))
                a.setVelocityX(60)
                const dt = 1000 / 60
                for (; step < 195; step++) {
                    if (step === 36) {
                        a.setVelocityX(0)
                        a.takeDamage(10, right, "true")
                        b.takeDamage(10, up, "true")
                    }
                    if (step === 42) a.takeDamage(10, up, "true")
                    if (step === 165) {
                        if (mode === "webgl") s.graphicsQuality.setPreset("high")
                        a.takeDamage(10, up, "true")
                        b.takeDamage(10, right, "true")
                    }
                    now += dt
                    window.draw =
                        (step < 36 && step % 3 === 0) || (step >= 36 && step < 64 && step % 2 === 0) || (step >= 165 && step % 2 === 1)
                    game.step((time += dt), dt)
                    const fx = sprites()
                    peak = Math.max(peak, fx.length)
                    if (label === "after" && !fx.some((o) => o.x === a.x && o.y === a.y && o.visible)) throw Error("body lag")
                    if (window.draw) {
                        ctx.drawImage(game.canvas, -160, -215)
                        frames.push(canvas.toDataURL().split(",")[1])
                    }
                }
                a.refreshStats()
                a.takeDamage(10, right, "true")
                s.disposeRoundResources()
                return { frames, events, peak, remaining: s.perRoundFx.getLength(), persistent: sprites().length }
            },
            { mode, label },
        )
        const base = `/out/${label}-${mode}`
        frames.forEach((f, i) => writeFileSync(`${base}-${i}.png`, Buffer.from(f, "base64")))
        writeFileSync(`${base}.json`, JSON.stringify(data))
        console.log(mode, data)
    } finally {
        await browser.close()
    }
}
