import { chromium } from "playwright"
import { writeFileSync } from "node:fs"
const [, , label, mode = "canvas"] = process.argv
const webgl = mode === "webgl"
const browser = await chromium.launch({ args: webgl ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : ["--disable-webgl"] })
try {
    const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
    page.setDefaultTimeout(240000)
    page.on("pageerror", console.error)
    const requests = []
    page.on("request", (r) => {
        if (/particles\/(rig\/)?(arrow|soul-knife)\./.test(r.url())) requests.push(new URL(r.url()).pathname)
    })
    await page.addInitScript(() => {
        Object.defineProperty(Object.prototype, "removeCanvas", {
            configurable: true,
            set(value) {
                Object.defineProperty(this, "removeCanvas", { value, configurable: true, writable: true })
                if (this.scene && this.anims && this.textures) {
                    window.game = this
                    const render = this.scene.render
                    this.scene.render = function (...args) {
                        if (window.draw) render.apply(this, args)
                    }
                }
            },
        })
    })
    await page.goto("http://127.0.0.1:17423/")
    await page.getByRole("button", { name: "Nova Masmorra" }).click()
    await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam)
    await page.waitForTimeout(2000)
    const { frames, ...data } = await page.evaluate(
        async ({ label, webgl }) => {
            const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
            const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
            const { SoulKnife } = await import("/src/game/objects/Projectile/SoulKnife.ts")
            const { EdnoSpectralShield } = await import("/src/game/fx/EdnoSpectralShield.ts")
            const Phaser = (await import(performance.getEntriesByType("resource").find((r) => r.name.includes("/phaser.js?")).name)).default
            game.loop.sleep()
            const s = game.scene.getScene("Game"),
                world = s.physics.world
            if (!!game.renderer.gl !== webgl || s.textures.exists("fx-soul-knife") !== (label === "after")) throw Error("renderer/revision")
            Phaser.Math.RND.sow(["123"])
            for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
            const units = ["freud", "freud", "megumin", "laherce", "skeleton", "skeleton", "skeleton"].map((name, i) => {
                const u = i < 4 ? CharacterRegistry.create(name, s, "u" + i) : MonsterRegistry.create(name, s)
                ;(i < 4 ? s.playerTeam : s.enemyTeam).add(u)
                u.refreshStats()
                u.body.reset(230 + i * 45, i < 4 ? 550 : 180)
                return u
            })
            const [a, b, m, l, t, n, r] = units
            s.requestStartRound()
            units.forEach((u, i) => {
                u.stopMoving()
                u.update = u.selfUpdate = () => {}
                u.health = u.maxHealth = 50000
                u.manaLocked = true
                u.tryCrit = () => false
                Object.defineProperties(u, { minDamageMultiplier: { value: 1 }, maxDamageMultiplier: { value: 1 } })
                u.body.reset(
                    ...[
                        [340, 550],
                        [445, 550],
                        [245, 535],
                        [530, 535],
                        [340, 205],
                        [190, 220],
                        [480, 215],
                    ][i],
                )
            })
            world.setFPS(60)
            world.setFPS = () => world
            world._elapsed = 0
            const frames = [],
                paths = [],
                hits = [],
                edges = [],
                resources = [],
                shots = []
            let time = performance.now(),
                step = 0
            const crop = document.createElement("canvas")
            crop.width = 440
            crop.height = 480
            const ctx = crop.getContext("2d")
            const tick = (clip) => {
                window.draw = !!clip
                step++
                game.step((time += 1000 / 60), 1000 / 60)
                const knives = s.projectiles.getChildren().filter((p) => p instanceof SoulKnife)
                for (const p of knives)
                    paths.push([step, p.x, p.y, p.body.x, p.body.y, p.body.width, p.body.height, p.body.halfWidth, p.rotation])
                if (clip) {
                    ctx.drawImage(game.canvas, -160, -130)
                    if (clip === "bounds")
                        for (const p of knives) {
                            ctx.strokeStyle = "#0f0"
                            ctx.strokeRect(p.body.x - 163, p.body.y - 133, 6, 6)
                        }
                    frames.push([clip, crop.toDataURL("image/webp", 0.96).split(",")[1]])
                }
            }
            const run = (count, clip, stride = 2) => {
                for (let i = 0; i < count; i++) tick(i % stride === 0 && (!webgl || i % 8 === 0) ? clip : null)
            }
            const count = () =>
                resources.push([
                    step,
                    s.projectiles.getLength(),
                    s.children.list.filter((p) => p instanceof SoulKnife).length,
                    world.colliders.getActive().length,
                    s.lights.lights.length,
                    s.events.listenerCount("update"),
                ])
            const probe = (angle = 0) => new SoulKnife(s, 340, 380, a).fireAtAngle(angle, 340, 380)
            tick()
            const p = probe(),
                zone = s.add.zone(0, 0, 1, 1)
            s.physics.add.existing(zone)
            tick()
            for (const d of [-0.51, -0.49, 0, 0.49, 0.51]) {
                zone.body.reset(p.x, 372 + d)
                edges.push(s.physics.overlap(p, zone))
            }
            zone.destroy()
            p.destroy()
            n.body.reset(510, 380)
            n.facing = "left"
            const shield = new EdnoSpectralShield(n, 1, () => {}),
                blocked = probe(),
                hp = n.health
            for (let i = 0; i < 24 && blocked.active; i++) tick()
            if (blocked.active || n.health !== hp) throw Error("shield")
            shield.cleanup()
            n.body.reset(190, 220)
            const fire = SoulKnife.prototype.fire
            SoulKnife.prototype.fire = function (target, ...args) {
                shots.push([step, units.indexOf(this.owner), units.indexOf(target)])
                return fire.call(this, target, ...args)
            }
            for (const target of [t, n, r]) {
                const take = target.takeDamage.bind(target)
                target.takeDamage = (...args) => {
                    const value = take(...args)
                    if (args[1] === a || args[1] === b) hits.push([step, units.indexOf(target), args[5], args[3], value])
                    return value
                }
            }
            s.graphicsQuality.setPreset("low")
            a.attributes.power.reset(30)
            a.target = t
            a.startAttack()
            run(90, "normal")
            a.tryCrit = () => true
            a.landAttack()
            run(48, "critical")
            const gained = a.shield
            a.landAttack()
            run(6, "near")
            n.body.reset(392, 550)
            n.emit("move", { x: n.x, y: n.y })
            if (a.target !== n) throw Error("retarget")
            run(62, "near", 1)
            n.body.reset(190, 220)
            s.graphicsQuality.setPreset("normal")
            a.target = r
            b.target = t
            m.target = t
            l.target = r
            for (const u of [a, b, m, l]) u.landAttack()
            m.castAbility()
            count()
            run(60, "mixed")
            s.graphicsQuality.setPreset("high")
            s.setManualGameSpeed(2)
            a.landAttack()
            run(26, "fast", 1)
            s.setManualGameSpeed(1)
            for (let i = 0; i < 8; i++) probe((i * Math.PI) / 4)
            run(14, "bounds")
            s.disposeRoundResources()
            const loop = probe()
            loop.setVelocity(0)
            run(40, "loop")
            loop.destroy()
            const lodged = probe()
            run(12, "wall")
            lodged.onHitWall()
            run(40, "wall")
            probe()
            count()
            s.clearFloor()
            tick()
            count()
            return { frames, paths, edges, hits, shots, gained, resources }
        },
        { label, webgl },
    )
    console.log(data.paths[0], data.edges, data.hits, data.shots, data.gained, data.resources, requests)
    writeFileSync(`${label}-${mode}.json`, JSON.stringify({ ...data, requests, frames }))
} finally {
    await browser.close()
}
