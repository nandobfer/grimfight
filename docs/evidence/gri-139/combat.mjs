import { chromium } from "playwright"
import { writeFileSync } from "node:fs"

const label = process.argv[2]
for (const mode of ["canvas", "webgl"]) {
    const browser = await chromium.launch({
        args: mode === "canvas" ? ["--disable-webgl"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    })
    try {
        const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
        page.on("pageerror", console.error)
        page.setDefaultTimeout(120000)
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
        await page.goto("http://localhost:18139")
        await page.getByRole("button", { name: "Nova Masmorra" }).click()
        await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam)
        const { frames, ...data } = await page.evaluate(
            async ({ mode, label }) => {
                game.loop.sleep()
                const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
                const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
                const { Arrow } = await import("/src/game/objects/Projectile/Arrow.ts")
                const P = (await import(performance.getEntriesByType("resource").find((x) => x.name.includes("/phaser.js?")).name))
                    .default
                const s = game.scene.getScene("Game"),
                    after = label !== "before"
                if (!!game.renderer.gl !== (mode === "webgl") || s.textures.exists("fx-edno-spectral-shield") !== after)
                    throw Error("revision/renderer")
                for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
                s.playerTeam.maxBoardWith = () => 5
                const units = ["edno", "megumin", "skeleton", "skeleton"].map((name, i) => {
                    const u = i < 2 ? CharacterRegistry.create(name, s, String(i)) : MonsterRegistry.create(name, s)
                    ;(i < 2 ? s.playerTeam : s.enemyTeam).add(u)
                    u.refreshStats()
                    return u
                })
                s.roundFlow.start()
                const [e, m, enemy, other] = units
                let step = 0,
                    seed = 139,
                    time = performance.now(),
                    clock = Date.now(),
                    peak = 0
                const dt = 1000 / 60,
                    events = [],
                    frames = [],
                    impacts = [],
                    samples = []
                Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
                Date.now = () => clock
                P.Math.RND.sow(["139"])
                s.physics.world.setFPS(60)
                s.physics.world._elapsed = 0
                units.forEach((u, i) => {
                    u.stopMoving()
                    u.body.reset(
                        ...[
                            [384, 420],
                            [248, 445],
                            [384, 225],
                            [248, 300],
                        ][i],
                    )
                    u.withTargetUpdate = u.newTarget = u.regenMana = () => {}
                    u.target = i === 0 ? enemy : i === 1 ? other : e
                    u.health = u.maxHealth = 10000
                    const damage = u.takeDamage.bind(u)
                    u.takeDamage = (...args) => {
                        const v = damage(...args)
                        events.push([step, "damage", i, u.health, u.shield])
                        return v
                    }
                })
                const fx = () => s.children.list.filter((o) => o.visible && o.texture?.key.startsWith("fx-edno-spectral-"))
                const overlap = s.physics.add.overlap.bind(s.physics.add)
                s.physics.add.overlap = (z, g, cb, ...rest) =>
                    g !== s.projectiles
                        ? overlap(z, g, cb, ...rest)
                        : overlap(
                              z,
                              g,
                              (zone, shot) => {
                                  const old = fx(),
                                      { x, y, owner } = shot
                                  cb(zone, shot)
                                  events.push([step, shot.active ? "pass" : "block", units.indexOf(owner), x, y])
                                  const added = fx().filter((o) => !old.includes(o))
                                  if (after && added.length !== Number(!shot.active)) throw Error("impact " + step)
                                  for (const o of added) impacts.push([step, o.x, o.y, o.frame.name])
                              },
                              ...rest,
                          )
                const canvas = document.createElement("canvas"),
                    ctx = canvas.getContext("2d")
                canvas.width = 400
                canvas.height = 320
                const render = game.scene.render.bind(game.scene)
                let draw = false
                game.scene.render = (...args) => {
                    if (draw) render(...args)
                }
                for (const [index, dir] of ["right", "down", "left", "up"].entries()) {
                    const roll = index ? 4 : 1
                    const between = P.Math.Between
                    P.Math.Between = (a, b) => {
                        const value = between(a, b)
                        if (a === 1 && b === 4) {
                            events.push([step, "d4", value, roll])
                            return roll
                        }
                        return value
                    }
                    e.facing = dir
                    e.gainMana(e.maxMana)
                    P.Math.Between = between
                    const a = e.aegis,
                        z = a.hitbox
                    events.push([step, dir, a.shieldCenters, e.shield, e.manaLocked, z.x, z.y, z.width, z.height])
                    if (a.shieldCenters.length !== roll) throw Error("roll")
                    for (let i = 0; i < (index === 3 ? 212 : 4); i++, step++) {
                        if (i === 0 || i === 70 || i === 125)
                            s.graphicsQuality.setPreset(i === 0 ? "low" : i === 70 ? "normal" : "high")
                        if (index === 3) {
                            if (label === "death") {
                                if (i === 22) e.takeDamage(e.shield / 2, enemy, "normal")
                                if (i === 38) e.takeDamage(e.shield * 1.5, enemy, "normal")
                                if (i === 78) e.die()
                                if (i === 98)
                                    for (const x of [315, 350, 400, 454]) new Arrow(s, 0, 0, enemy).fireAtAngle(Math.PI / 2, x, 240)
                            }
                            if ([2, 34, 58, 92, 126, 167, 186].includes(i))
                                new Arrow(s, 0, 0, enemy).fireAtAngle(
                                    Math.PI / 2,
                                    384 + ({ 34: 80, 58: -47, 92: 35 }[i] || 0),
                                    i === 167 ? 260 : 240,
                                )
                            if (i === 40) new Arrow(s, 0, 0, e).fireAtAngle(-Math.PI / 2, 360, 420)
                            if (i === 52) {
                                m.landAttack()
                                m.castAbility()
                            }
                            if (i === 84) e.setVelocityX(30)
                            if (i === 108) e.setVelocityX(0)
                        }
                        draw = i === 3 || (index === 3 && (i % 4 === 0 || (i >= 174 && i < 190)))
                        clock += dt
                        game.step((time += dt), dt)
                        peak = Math.max(peak, fx().length)
                        if (draw) {
                            ctx.drawImage(game.canvas, 176, 204, 400, 320, 0, 0, 400, 320)
                            frames.push(canvas.toDataURL().split(",")[1])
                            samples.push([step, i, e.x, e.y, e.shield, e.manaLocked, !!z.active])
                        }
                    }
                    if (
                        label === "death" &&
                        index === 3 &&
                        (!events.some(([step, type]) => step > 110 && type === "block") || e.shield > 0)
                    )
                        throw Error("death fixture")
                    a.cleanup()
                }
                s.disposeRoundResources()
                if (fx().length) throw Error("leak")
                return {
                    frames,
                    events,
                    impacts,
                    samples,
                    peak,
                    loads: performance
                        .getEntriesByType("resource")
                        .filter((x) => x.name.includes("/edno-spectral-"))
                        .map((x) => x.name),
                }
            },
            { mode, label },
        )
        frames.forEach((frame, i) => writeFileSync(`${label}-${mode}-${i}.png`, Buffer.from(frame, "base64")))
        writeFileSync(`${label}-${mode}.json`, JSON.stringify(data))
        console.log(mode, data.events, data.peak)
    } finally {
        await browser.close()
    }
}
