import { chromium } from "playwright"
import { writeFileSync } from "node:fs"
const [, , label, mode] = process.argv
const webgl = mode === "webgl"
const browser = await chromium.launch({ args: webgl ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : ["--disable-webgl"] })
try {
    const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
    page.setDefaultTimeout(360000)
    page.on("pageerror", console.error)
    const requests = []
    page.on("request", (r) => {
        if (/particles\/(rig\/)?arrow\./.test(r.url())) requests.push(new URL(r.url()).pathname)
    })
    await page.addInitScript((sampleRendering) => {
        Object.defineProperty(Object.prototype, "removeCanvas", {
            configurable: true,
            set(value) {
                Object.defineProperty(this, "removeCanvas", { value, writable: true, configurable: true })
                if (this.scene && this.anims && this.textures) {
                    window.game = this
                    // On software GL, submit draws only for the frames being inspected.
                    if (sampleRendering) {
                        const render = this.scene.render
                        this.scene.render = function (...args) {
                            if (window.draw) render.apply(this, args)
                        }
                    }
                }
            },
        })
    }, webgl)
    await page.goto(label === "before" ? "http://127.0.0.1:17415/" : "http://[::1]:7415/")
    await page.getByRole("button", { name: "Nova Masmorra" }).click()
    await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam, undefined, { polling: 200 })
    await page.waitForTimeout(2200)
    const { frames, ...metrics } = await page.evaluate(
        async ({ webgl, mode, label }) => {
            const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
            const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
            const { Arrow } = await import("/src/game/objects/Projectile/Arrow.ts")
            const { EdnoSpectralShield } = await import("/src/game/fx/EdnoSpectralShield.ts")
            const Phaser = (await import(performance.getEntriesByType("resource").find((r) => r.name.includes("/phaser.js?")).name)).default
            const s = game.scene.getScene("Game"),
                world = s.physics.world
            if (s.textures.exists("fx-arrow") !== (label !== "before")) throw Error("wrong revision")
            game.loop.sleep()
            if (!!game.renderer.gl !== webgl) throw Error("renderer")
            Phaser.Math.RND.sow(["115"])
            for (const team of [s.playerTeam, s.enemyTeam]) for (const unit of [...team.getChildren()]) team.remove(unit, true, true)
            const units = ["laherce", "laherce", "megumin", "skeleton_archer", "skeleton", "skeleton", "skeleton"].map((name, i) => {
                const u = i < 3 ? CharacterRegistry.create(name, s, "unit" + i) : MonsterRegistry.create(name, s)
                ;(i < 3 ? s.playerTeam : s.enemyTeam).add(u)
                u.refreshStats()
                u.body.reset(240 + i * 42, i < 3 ? 565 : 180)
                return u
            })
            const [a, b, m, e, t, l, r] = units
            s.requestStartRound()
            for (const u of units) {
                u.stopMoving()
                u.update = u.selfUpdate = () => {}
                u.manaLocked = true
                u.health = u.maxHealth = 50000
            }
            world.setFPS(60)
            world._elapsed = 0
            world.setFPS = () => world
            let time = performance.now(),
                step = 0,
                peak = 0,
                lights = 0
            const frames = [],
                hits = [],
                angles = [],
                wall = [],
                variants = [],
                edges = [],
                contacts = [],
                paths = [],
                resources = []
            const now = () => Math.round(s.combatClock.nowMs * 1000) / 1000
            const ALPHA = 180
            // Read only the current trimmed rectangle; project opaque texel centers at the Arcade contact.
            const maskDistance = (p) => {
                const f = p.frame,
                    canvas = document.createElement("canvas")
                canvas.width = f.cutWidth
                canvas.height = f.cutHeight
                const ctx = canvas.getContext("2d")
                ctx.drawImage(f.source.image, -f.cutX, -f.cutY)
                const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data
                let distance = Infinity
                for (let i = 0; i < pixels.length / 4; i++) {
                    if (pixels[i * 4 + 3] < ALPHA) continue
                    const texel = (i % canvas.width) + 0.5 + f.x
                    const x = ((p.flipX ? f.realWidth - texel : texel) - p.displayOriginX) * p.scaleX
                    const y = (Math.floor(i / canvas.width) + 0.5 + f.y - p.displayOriginY) * p.scaleY
                    const dx = p.x + x * Math.cos(p.rotation) - y * Math.sin(p.rotation) - p.body.x
                    const dy = p.y + x * Math.sin(p.rotation) + y * Math.cos(p.rotation) - p.body.y
                    distance = Math.min(distance, Math.hypot(dx, dy))
                }
                if (!Number.isFinite(distance)) throw Error("empty mask")
                return +distance.toFixed(3)
            }
            const count = () => [
                s.projectiles.getLength(),
                s.children.list.filter((p) => p instanceof Arrow).length,
                world.colliders.getActive().length,
                s.lights.lights.length,
                s.events.listenerCount("update"),
            ]
            const tick = () => {
                step++
                window.draw = webgl && [89, 135, 140, 148, 231].includes(step)
                game.step((time += 1000 / 60), 1000 / 60)
                if (window.draw) frames.push(game.canvas.toDataURL().split(",")[1])
                peak = Math.max(peak, s.projectiles.getLength())
                lights = Math.max(lights, s.lights.lights.length)
            }
            const snap = () => {
                if (!webgl && !mode) frames.push(game.canvas.toDataURL().split(",")[1])
            }
            const shot = (angle) => new Arrow(s, 384, 380, a).fireAtAngle(angle, 384, 380)
            const read = (p) => {
                const h = p.body
                return [
                    p.startX,
                    p.startY,
                    p.x,
                    p.y,
                    h.x,
                    h.y,
                    h.width,
                    h.height,
                    h.halfWidth,
                    h.isCircle,
                    p.rotation,
                    h.velocity.x,
                    h.velocity.y,
                ]
            }
            tick()
            for (let i = 0; i < 8; i++) {
                const p = shot((i * Math.PI) / 4)
                tick()
                angles.push(read(p))
                p.destroy()
            }
            e.target = a
            for (const action of ["landAttack", "castAbility"]) {
                e[action]()
                const p = s.projectiles.getChildren()[0]
                tick()
                variants.push(read(p))
                p.destroy()
            }
            const probe = shot(0),
                zone = s.add.zone(0, 0, 1, 1)
            s.physics.add.existing(zone)
            tick()
            for (const d of [-0.51, -0.49, 0, 0.49, 0.51]) {
                zone.body.reset(probe.body.center.x, probe.body.center.y + d)
                edges.push(s.physics.overlap(probe, zone))
            }
            zone.destroy()
            probe.destroy()
            t.body.reset(510, 380)
            t.facing = "left"
            const shield = new EdnoSpectralShield(t, 1, () => {})
            const blocked = shot(0),
                hp = t.health
            for (let i = 0; i < 24 && blocked.active; i++) tick()
            if (blocked.active || t.health !== hp) throw Error("shield")
            shield.cleanup()
            const layout = [
                [310, 570],
                [470, 570],
                [395, 530],
                [310, 135],
                [310, 225],
                [180, 210],
                [570, 235],
            ]
            units.forEach((u, i) => u.body.reset(...layout[i]))
            a.target = t
            b.target = r
            m.target = t
            tick()
            const launch = Arrow.prototype.fireAtAngle,
                shots = []
            Arrow.prototype.fireAtAngle = function (...args) {
                const p = launch.apply(this, args),
                    hit = p.onHit,
                    id = shots.length
                shots.push([step, p.startX, p.startY, p.rotation, now()])
                p.onHit = function (v) {
                    if (mode === "hidden") p.visible = false
                    if (!p.visible || !p.active || !p.alpha || !p.scaleX) throw Error("invisible hit")
                    hits.push([step, id, units.indexOf(v), p.body.x, p.body.y, p.x, p.y, now()])
                    contacts.push([id, p.frame.name, maskDistance(p)])
                    return hit.call(p, v)
                }
                if (mode === "offset") p.body.offset.y += 10
                return p
            }
            for (let i = 0; i < 150; i++) {
                if (i === 0) a.landAttack()
                if (i === 40) {
                    const seed = Phaser.Math.RND.state()
                    a.castAbility()
                    if (Phaser.Math.RND.state() !== seed) throw Error("Volley advanced gameplay RNG")
                }
                if (i === 85) {
                    a.castAbility()
                    b.castAbility()
                    m.landAttack()
                }
                if (i === 100) m.castAbility()
                if (i === 110) s.graphicsQuality.setPreset("high")
                if (i === 120) s.graphicsQuality.setPreset("low")
                if (i === 125) s.setManualGameSpeed(2)
                tick()
                for (const p of s.projectiles.getChildren())
                    if (p instanceof Arrow && Math.abs(p.body.y - p.y + 8) > 0.001) throw Error("offset " + JSON.stringify(read(p)))
                for (const p of s.perRoundFx.getChildren())
                    if (p instanceof Arrow && !p.logged) {
                        p.logged = true
                        wall.push([step, p.x, p.y, p.body.enable, p.active])
                    }
                if (i === 64) for (const p of s.projectiles.getChildren()) if (p instanceof Arrow) paths.push(read(p))
                if ([0, 64, 90, 120, 149].includes(i)) resources.push(count())
                if (i % 2 === 0) snap()
            }
            s.setManualGameSpeed(1)
            Arrow.prototype.fireAtAngle = launch
            const loop = shot(0)
            loop.body.stop()
            for (let i = 0; i < 40; i++) {
                tick()
                if (i >= 24) snap()
            }
            loop.destroy()
            t.body.reset(429, 380)
            const near = shot(0),
                close = []
            near.onHit = (v) => {
                close.push(step, units.indexOf(v), near.body.x, near.body.y)
                near.destroy()
            }
            for (let i = 0; i < 12 && near.active; i++) {
                tick()
                if (i === 0) snap()
            }
            if (close[1] !== units.indexOf(t)) throw Error("near")
            t.body.reset(...layout[4])
            const consumers = []
            for (const u of [a, b, m]) s.playerTeam.remove(u, true, true)
            for (const [index, name] of ["nala", "helyna", "vania"].entries()) {
                const u = CharacterRegistry.create(name, s, name)
                s.playerTeam.add(u)
                u.refreshStats()
                u.body.reset(230, 320 + index * 74)
                u.target = r
                u.active = true
                if (name === "vania") u.attacksCount = 2
                u.landAttack()
                const p = s.projectiles.getChildren().find((p) => p.owner === u)
                consumers.push([name, p.sprite, p.tintTopLeft, p.rotation])
            }
            for (let i = 0; i < 15; i++) tick()
            snap()
            s.clearFloor()
            tick()
            resources.push(count())
            if (s.children.list.some((p) => p instanceof Arrow)) throw Error("cleanup")
            return { frames, angles, variants, edges, shots, hits, wall, peak, lights, paths, contacts, resources, consumers, close }
        },
        { mode, webgl, label },
    )
    console.log(metrics.variants, metrics.edges, metrics.hits.length, metrics.wall.length, metrics.peak, requests)
    const key = label + (webgl ? "-webgl" : "")
    writeFileSync(`${key}.json`, JSON.stringify({ ...metrics, requests }) + "\n")
    frames.forEach((data, i) => writeFileSync(`${key}-${i}.png`, Buffer.from(data, "base64")))
} finally {
    await browser.close()
}
