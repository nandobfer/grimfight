import { chromium } from "playwright"
import { writeFileSync } from "node:fs"

const label = process.argv[2]
for (const mode of process.argv.slice(3)) {
    const browser = await chromium.launch({
        args: mode !== "webgl" ? ["--disable-webgl"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    })
    try {
        const page = await browser.newPage({ viewport: mode === "mobile" ? { width: 390, height: 844 } : { width: 1152, height: 768 } })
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
        await page.goto("http://127.0.0.1:18132")
        await page.getByRole("button", { name: "Nova Masmorra" }).evaluate((el) => el.click())
        await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam)
        const { frames, ...data } = await page.evaluate(
            async ({ mode, label }) => {
                game.loop.sleep()
                const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
                const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
                const P = (await import(performance.getEntriesByType("resource").find((x) => x.name.includes("/phaser.js?")).name)).default
                const s = game.scene.getScene("Game")
                if (!!game.renderer.gl !== (mode === "webgl") || s.textures.exists("fx-poison-bubble") !== (label === "after"))
                    throw Error("renderer or revision")
                s.graphicsQuality.setPreset(mode === "canvas" ? "low" : "normal")
                for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
                s.playerTeam.maxBoardWith = () => 5
                if (mode === "mobile") {
                    const { cathedral } = await import("/src/game/systems/Arena/themes/FrozenCathedral.ts")
                    const { EdnoSpectralShield } = await import("/src/game/fx/EdnoSpectralShield.ts")
                    const { PoisonBubble } = await import("/src/game/objects/Projectile/PoisonBubble.ts")
                    s.applyArenaTheme({ theme: cathedral.id, seed: 42 })
                    // Additional contrast stress: the cathedral floor itself is dark blue.
                    s.add.rectangle(384, 384, 410, 365, 0xd9f6ff, 0.68).setDepth(-1)
                    const [lucio, liz, edno, target, enemy] = ["lucio", "lizwan", "edno", "skeleton", "skeleton"].map((id, i) => {
                        const u = i < 3 ? CharacterRegistry.create(id, s, String(i)) : MonsterRegistry.create(id, s)
                        ;(i < 3 ? s.playerTeam : s.enemyTeam).add(u)
                        u.refreshStats()
                        u.stopMoving()
                        u.withTargetUpdate = u.newTarget = u.regenMana = () => {}
                        u.health = u.maxHealth = 10000
                        return u
                    })
                    s.roundFlow.start()
                    ;[lucio, liz, edno, target, enemy].forEach((u, i) =>
                        u.body.reset(
                            ...[
                                [265, 460],
                                [350, 460],
                                [490, 460],
                                [265, 260],
                                [490, 260],
                            ][i],
                        ),
                    )
                    lucio.target = liz.target = target
                    edno.facing = "up"
                    const shield = new EdnoSpectralShield(edno, 4, () => {})
                    const incoming = new PoisonBubble(s, edno.x, edno.y - 180, enemy, "Poison Bubble").fireAtAngle(
                        Math.PI / 2,
                        edno.x,
                        edno.y - 180,
                    )
                    let blocked = false
                    const contact = s.onHitFx.bind(s)
                    s.onHitFx = (kind, x, y, ...rest) => {
                        if (kind === "poison" && incoming.active && x === incoming.x && y === incoming.y) blocked = true
                        return contact(kind, x, y, ...rest)
                    }
                    lucio.landAttack()
                    const frames = []
                    let time = performance.now(),
                        intercepted = false
                    window.draw = true
                    for (let i = 0; i <= 100; i++) {
                        if (i === 45) liz.landAttack()
                        if (i === 70) liz.castAbility()
                        if (i === 76) lucio.castAbility()
                        game.step((time += 1000 / 60), 1000 / 60)
                        if (i === 35 || i === 70 || i === 100 || (!incoming.active && !intercepted))
                            frames.push(game.canvas.toDataURL().split(",")[1])
                        if (!incoming.active && !intercepted) {
                            if (edno.statusEffects.size || !blocked)
                                throw Error(
                                    JSON.stringify({
                                        blocked,
                                        i,
                                        edno: [edno.x, edno.y],
                                        effects: edno.statusEffects.size,
                                        shield: shield.shieldCenters,
                                    }),
                                )
                            intercepted = true
                        }
                    }
                    shield.cleanup()
                    s.disposeRoundResources()
                    const left = s.children.list.filter((o) => o.texture?.key.startsWith("fx-poison-bubble")).length
                    if (!intercepted || left) throw Error("interception or interrupted Nova")
                    return { frames, intercepted, left, count: frames.length }
                }
                const units = Array.from({ length: 7 }, (_, i) => {
                    const u = i < 2 ? CharacterRegistry.create("lucio", s, String(i)) : MonsterRegistry.create("skeleton", s)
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
                            [330, 440],
                            [430, 440],
                            [330, 260],
                            [430, 260],
                            [380, 300],
                            [510, 330],
                            [260, 330],
                        ][i],
                    )
                    u.maxHealth = u.health = 10000
                    u.stopMoving()
                    u.critChance = 0
                    const calculate = u.calculateDamage.bind(u)
                    u.calculateDamage = (...args) => {
                        const random = Math.random
                        const state = P.Math.RND.state()
                        Math.random = () => 0.5
                        P.Math.RND.sow(["damage"])
                        try {
                            return calculate(...args)
                        } finally {
                            Math.random = random
                            P.Math.RND.state(state)
                        }
                    }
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
                const { Bramblevest } = await import("/src/game/systems/Items/completed/Bramblevest.ts")
                const canvas = document.createElement("canvas")
                canvas.width = 440
                canvas.height = 400
                const ctx = canvas.getContext("2d")
                const sprites = () => s.children.list.filter((o) => o.texture?.key.startsWith("fx-poison-bubble"))
                const path = [],
                    walls = [],
                    loads = performance
                        .getEntriesByType("resource")
                        .filter((e) => e.name.includes("/particles/rig/poison"))
                        .map((e) => new URL(e.name).pathname)
                const shots = new Set()
                let lethal = false
                const dt = 1000 / 60
                for (; step < 350; step++) {
                    if (step === 0) a.landAttack()
                    if (step === 80) {
                        a.castAbility()
                        b.castAbility()
                    }
                    if (step === 115) {
                        s.graphicsQuality.setPreset("high")
                        s.setManualGameSpeed(2)
                    }
                    if (step === 205) {
                        s.graphicsQuality.setPreset("low")
                        s.setManualGameSpeed(1)
                        b.takeDamage(100000, right, "true")
                        new Bramblevest(s).applyModifier(units[4])
                        a.health = 1
                        a.target = right
                        a.landAttack()
                    }
                    for (const p of s.projectiles.getChildren())
                        if (!shots.has(p)) {
                            shots.add(p)
                            const hit = p.onHitWall.bind(p)
                            p.onHitWall = () => {
                                walls.push([step, p.body.center.x, p.body.center.y])
                                hit()
                            }
                        }
                    now += dt
                    window.draw = step < 180 ? step % 4 === 0 : step >= 241
                    game.step((time += dt), dt)
                    const p = s.projectiles.getChildren()[0]
                    if (p && step % 10 === 0) path.push([step, p.x, p.y, p.body.center.x, p.body.center.y, p.body.radius])
                    const fx = sprites()
                    peak = Math.max(peak, fx.length)
                    if (window.draw) {
                        ctx.drawImage(game.canvas, -160, -175)
                        if (step === 32) {
                            const point = s.cameras.main.getWorldPoint(0, 0)
                            const z = s.cameras.main.zoom
                            ctx.strokeStyle = "cyan"
                            ctx.beginPath()
                            ctx.arc(
                                (p.body.center.x - point.x) * z - 160,
                                (p.body.center.y - point.y) * z - 175,
                                p.body.radius * z,
                                0,
                                Math.PI * 2,
                            )
                            ctx.stroke()
                        }
                        frames.push(canvas.toDataURL().split(",")[1])
                    }
                    if (s.state === "idle") {
                        lethal = true
                        break
                    }
                }
                s.disposeRoundResources()
                return {
                    frames,
                    count: frames.length,
                    loads,
                    lethal,
                    path,
                    walls,
                    events,
                    peak,
                    remaining: s.perRoundFx.getLength(),
                    persistent: sprites().length,
                }
            },
            { mode, label },
        )
        const base = `/out/${label}-${mode}`
        frames.forEach((f, i) => writeFileSync(`${base}-${i}.png`, Buffer.from(f, "base64")))
        writeFileSync(`${base}.json`, JSON.stringify(data))
        console.log(mode, data.count, data.lethal, data.events?.length, data.peak, data.path?.[0])
    } finally {
        await browser.close()
    }
}
