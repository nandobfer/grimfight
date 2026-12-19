import { chromium } from "playwright"
import { writeFileSync } from "node:fs"
const [, , label, mode] = process.argv
const lighting = label.startsWith("lighting-")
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
    await page.goto(lighting ? "http://127.0.0.1:17416/" : label === "before" ? "http://127.0.0.1:17415/" : "http://[::1]:7415/")
    await page.getByRole("button", { name: "Nova Masmorra" }).click()
    await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam, undefined, { polling: 200 })
    await page.waitForTimeout(2200)
    const { frames, ...metrics } = await page.evaluate(
        async ({ webgl, mode, label, lighting }) => {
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
            const lit = { pipeline: {}, samples: {}, sequence: [], presets: [], consumers: [] }
            const pipeline = (p) => (webgl ? p.getPipelineName() : "Canvas")
            const arrows = () => s.projectiles.getChildren().filter((p) => p instanceof Arrow)
            const record = (key, list) => {
                lit.pipeline[key] = list.map(pipeline)
            }
            if (lighting) {
                s.graphicsQuality.setPreset("low")
                if (label === "lighting-mutation") {
                    const fire = Arrow.prototype.fireAtAngle
                    Arrow.prototype.fireAtAngle = function (...args) {
                        this.resetPipeline()
                        return fire.apply(this, args)
                    }
                }
            }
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
            const tick = (clip) => {
                step++
                window.draw = lighting ? Boolean(clip) : webgl && [89, 135, 140, 148, 231].includes(step)
                game.step((time += 1000 / 60), 1000 / 60)
                if (window.draw) {
                    if (lighting) lit.sequence.push([clip, step, frames.length])
                    frames.push(game.canvas.toDataURL().split(",")[1])
                }
                peak = Math.max(peak, s.projectiles.getLength())
                lights = Math.max(lights, s.lights.lights.length)
            }
            const snap = () => {
                if (!lighting && !webgl && !mode) frames.push(game.canvas.toDataURL().split(",")[1])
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
            // Render the same step against two mattes to recover actual coverage (including trim,
            // camera, rotation, filtering and scale). No physics, animation or flicker advances.
            function measure(key, list) {
                const [p] = list
                const matte = s.add.rectangle(384, 384, 768, 768, 0).setDepth(999)
                const draw = () => {
                    window.draw = true
                    game.renderer.preRender()
                    game.scene.render(game.renderer)
                    game.renderer.postRender()
                    frames.push(game.canvas.toDataURL().split(",")[1])
                    return frames.length - 1
                }
                const camera = s.cameras.main
                const positions = list.map((q) => {
                    const pos = camera.matrix.transformPoint(q.x - camera.scrollX, q.y - camera.scrollY)
                    return [pos.x, pos.y, q.rotation, q.frame.name, q.alpha, q.body.x, q.body.y]
                })
                const black = draw()
                matte.setFillStyle(0xffffff)
                const white = draw()
                matte.setFillStyle(0)
                s.lights.setAmbientColor(0x555555)
                const dark = draw()
                s.createLight()
                const lamp = s.lights.addLight(p.x, p.y, 108, 0xffb060, 1.4)
                const local = draw()
                s.lights.removeLight(lamp)
                const restored = draw()
                matte.destroy()
                lit.samples[key] = { positions, black, white, dark, local, restored, alpha: ALPHA }
            }
            if (lighting) {
                const p = shot(0)
                tick()
                record("probe", [p])
                measure("single", [p])
                p.destroy()
                if (label === "lighting-mutation") return { frames, lit }
                const { left, top } = s.arenaBounds
                const bolt = new Arrow(s, left + 240, top + 20, a).fireAtAngle(Math.PI, left + 240, top + 20)
                const probe = s.lights.addLight(left, top, 150, 0xff6600, 2.5)
                try {
                    for (let i = 0; i < 54 && bolt.scene; i++) {
                        tick(i % 2 === 0 ? 'lamp' : undefined)
                        if (!bolt.active && bolt.scene && bolt.alpha < 1 && !lit.pipeline.wall) {
                            record('wall', [bolt])
                            lit.fade = [bolt.alpha, bolt.x, bolt.y, bolt.frame.name]
                        }
                    }
                } finally {
                    s.lights.removeLight(probe)
                    bolt.destroy()
                }
            }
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
                if (lighting) record(action, [p])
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
                if (i === 0) {
                    lit.start = count()
                    a.landAttack()
                    if (lighting) record("basic", arrows())
                }
                if (i === 40) {
                    const seed = Phaser.Math.RND.state()
                    a.castAbility()
                    if (lighting) {
                        record("volley", arrows())
                        lit.volley = count()
                    }
                    if (Phaser.Math.RND.state() !== seed) throw Error("Volley advanced gameplay RNG")
                }
                if (i === 85) {
                    if (lighting) s.graphicsQuality.setPreset("normal")
                    a.castAbility()
                    b.castAbility()
                    m.landAttack()
                }
                if (i === 100) m.castAbility()
                if (i === 110) s.graphicsQuality.setPreset("high")
                if (i === 120) s.graphicsQuality.setPreset("low")
                if (i === 125) s.setManualGameSpeed(2)
                tick(lighting && i % 2 === 0 && i < 140 ? (i < 40 ? "single" : i < 86 ? "volley" : "mixed") : undefined)
                if (lighting && i === 64) measure("volley", arrows())
                if (lighting && [64, 90, 110, 120].includes(i)) {
                    const list = arrows()
                    lit.presets.push([
                        s.graphicsQuality.preset,
                        list.map(pipeline),
                        count(),
                        list.every((p) => p.visible && p.anims.isPlaying && !p.light),
                    ])
                }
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
            if (lighting) s.graphicsQuality.setPreset("high")
            for (const u of [a, b, m]) s.playerTeam.remove(u, true, true)
            for (const [index, name] of ["nala", "helyna", "vania"].entries()) {
                const u = CharacterRegistry.create(name, s, name)
                s.playerTeam.add(u)
                u.refreshStats()
                u.body.reset(230, 320 + index * 74)
                u.target = r
                u.active = true
                if (lighting && name === "vania") {
                    u.landAttack()
                    const ordinary = arrows().find((p) => p.owner === u)
                    lit.consumers.push(["vania-basic", pipeline(ordinary), !!ordinary.light])
                    ordinary.destroy()
                }
                if (name === "vania") u.attacksCount = 2
                u.landAttack()
                const p = s.projectiles.getChildren().find((p) => p.owner === u)
                consumers.push([name, p.sprite, p.tintTopLeft, p.rotation])
                if (lighting) lit.consumers.push([name, pipeline(p), !!p.light])
            }
            for (let i = 0; i < 15; i++) tick()
            snap()
            s.clearFloor()
            tick()
            resources.push(count())
            if (s.children.list.some((p) => p instanceof Arrow)) throw Error("cleanup")
            return {
                frames,
                angles,
                variants,
                edges,
                shots,
                hits,
                wall,
                peak,
                lights,
                paths,
                contacts,
                resources,
                consumers,
                close,
                lit: lighting ? lit : undefined,
            }
        },
        { mode, webgl, label, lighting },
    )
    console.log(metrics.variants, metrics.edges, metrics.hits?.length, metrics.wall?.length, metrics.peak, requests)
    const key = label + (webgl ? "-webgl" : "")
    writeFileSync(`${key}.json`, JSON.stringify({ ...metrics, requests }) + "\n")
    frames.forEach((data, i) => writeFileSync(`${key}-${i}.png`, Buffer.from(data, "base64")))
} finally {
    await browser.close()
}
