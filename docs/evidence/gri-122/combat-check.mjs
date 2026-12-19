import { chromium } from "playwright"
import { writeFileSync } from "node:fs"
const [, , label, mode, mutation] = process.argv
const browser = await chromium.launch({ args: mode === "canvas" ? ["--disable-webgl"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] })
try {
    const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
    page.setDefaultTimeout(180000)
    page.on("pageerror", console.error)
    await page.addInitScript(() => {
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
    await page.goto(`http://127.0.0.1:${label === "before" ? 17423 : 17422}/`)
    await page.getByRole("button", { name: "Nova Masmorra" }).click()
    await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam, undefined, { timeout: 120000 })
    await page.waitForTimeout(1800)
    const result = await page.evaluate(
        async ({ label, mode, mutation }) => {
            const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
            const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
            const { VANIA_ATLAS_MUZZLE } = await import("/src/game/creature/classes/VaniaCrossbow.ts")
            const s = game.scene.getScene("Game"),
                w = s.physics.world
            if (!!game.renderer.gl !== (mode === "webgl") || s.textures.exists("fx-silver-bolt") !== (label === "after"))
                throw Error("renderer/revision")
            game.loop.sleep()
            for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
            const units = ["vania", "vania", "megumin", "skeleton", "skeleton", "skeleton"].map((name, i) => {
                const u = i < 3 ? CharacterRegistry.create(name, s, "u" + i) : MonsterRegistry.create(name, s)
                ;(i < 3 ? s.playerTeam : s.enemyTeam).add(u)
                u.refreshStats()
                u.body.reset(200 + i * 60, i < 3 ? 520 : 200)
                return u
            })
            s.requestStartRound()
            for (const u of units) {
                u.stopMoving()
                u.update = u.selfUpdate = () => {}
                u.manaLocked = true
                u.health = u.maxHealth = 50000
                u.tryCrit = () => false
                u.minDamageMultiplier = u.maxDamageMultiplier = 1
            }
            const [a, b, m, t, v, z] = units
            w.setFPS(60)
            w._elapsed = 0
            w.setFPS = () => w
            s.graphicsQuality.setPreset("low")
            const frames = [],
                shots = [],
                resources = []
            const count = () =>
                resources.push({
                    projectiles: s.projectiles.getLength(),
                    fx: s.perRoundFx.getLength(),
                    lights: s.graphicsQuality.lightBudget.inUse,
                    updates: s.events.listenerCount("update"),
                    colliders: w.colliders.getActive().length,
                    timers: s.time._active.length + s.time._pendingInsertion.length,
                    tweens: s.tweens.getTweens().length,
                })
            let time = performance.now(),
                step = 0
            const start = s.combatClock.nowMs
            const now = () => Math.round(s.combatClock.nowMs - start)
            const pos = (o) => [o.x, o.y]
            const visible = (o) => o.active && o.visible && o.alpha > 0 && o.scaleX > 0 && o.scaleY > 0 && s.cameras.main.worldView.contains(o.x, o.y)
            const numbers = () => s.children.list.filter((c) => c.front && c.back && c.visible && c.alpha > 0)
            const first = []
            for (const u of [a, b]) {
                const land = u.landAttack.bind(u),
                    flash = u.flashCrossbow.bind(u),
                    hit = u.onHit.bind(u)
                let fx,
                    hits = 0
                u.flashCrossbow = (...args) => {
                    fx = flash(...args)
                    return fx
                }
                u.onHit = (...args) => {
                    hits++
                    return hit(...args)
                }
                u.landAttack = () => {
                    land()
                    const p = s.projectiles.getChildren().at(-1),
                        f = fx.graphic ?? fx
                    const [, pose, dir] = u.anims.currentAnim.key.split("-"),
                        off = VANIA_ATLAS_MUZZLE[pose][dir]
                    if (Math.hypot(f.x - u.x - off.x * u.scaleX, f.y - u.y - off.y * u.scaleY) > 0.01 || !visible(p) || p.x !== u.x || p.y !== u.y)
                        throw Error("launch")
                    const shot = {
                        unit: units.indexOf(u),
                        step,
                        ms: now(),
                        pose,
                        dir,
                        frame: u.anims.currentFrame.index,
                        flash: pos(f),
                        texture: p.sprite,
                        light: !!p.light,
                        origin: pos(p),
                        angle: p.rotation,
                    }
                    if (shot.frame !== u.getAttackAnimationImpactFrame(pose) || f.depth !== u.depth + 1 || Math.abs(f.rotation - p.rotation) > 0.001)
                        throw Error("release")
                    shots.push(shot)
                    if (mutation === "offset") p.body.offset.y += 10
                    const readFirst = () => {
                        if (shot.first) return
                        const q = p.body
                        shot.first = [step, q.x, q.y, q.width, q.height, q.offset.x, q.offset.y]
                        if (Math.abs((q.offset.y - p.displayOriginY) * p.scaleY + 8) > 0.01 || Math.abs(q.width - 0.2) > 0.001) throw Error("body")
                    }
                    first.push(readFirst)
                    const impact = p.onHit.bind(p)
                    p.onHit = (enemy) => {
                        readFirst()
                        if (mutation === "hidden") p.visible = false
                        const box = enemy.getBounds(),
                            art = p.getBounds()
                        if (!visible(p) || art.right < box.left || art.left > box.right || art.bottom < box.top || art.top > box.bottom)
                            throw Error("contact " + JSON.stringify([pos(p), pos(enemy)]))
                        const hp = enemy.health,
                            old = new Set(numbers()),
                            n = hits,
                            take = enemy.takeDamage
                        shot.contact = {
                            step,
                            ms: now(),
                            target: units.indexOf(enemy),
                            sprite: pos(p),
                            body: pos(p.body),
                            alpha: p.alpha,
                            scale: p.scaleX,
                            visible: visible(p),
                        }
                        enemy.takeDamage = function (...args) {
                            shot.raw = args[0]
                            shot.type = args[2]
                            shot.crit = args[3]
                            return take.apply(this, args)
                        }
                        impact(enemy)
                        enemy.takeDamage = take
                        const text = numbers().find((c) => !old.has(c))
                        shot.hp = [hp, enemy.health]
                        shot.loss = hp - enemy.health
                        shot.onHit = hits - n
                        shot.disposed = !p.scene
                        shot.text = text?.list.map((l) => l.visible && l.text)
                        shot.textY = text?.y
                        if (shot.loss <= 0 || shot.onHit !== 1 || !shot.text?.every((x) => x === String(Math.round(shot.loss))) || p.active)
                            throw Error(JSON.stringify(shot))
                    }
                }
            }
            const crop = document.createElement("canvas")
            crop.width = 440
            crop.height = 360
            function tick(record = false) {
                step++
                window.draw = record && step % 2 === 0
                game.step((time += 1000 / 60), 1000 / 60)
                for (const read of first.splice(0)) read()
                if (window.draw) {
                    crop.getContext("2d").drawImage(game.canvas, -160, -200)
                    frames.push(crop.toDataURL().split(",")[1])
                }
            }
            for (let i = 0; i < 5; i++) tick()
            count()
            for (const [i, [x, y]] of [
                [530, 430],
                [530, 430],
                [530, 430],
                [270, 245],
                [270, 245],
                [270, 245],
                [220, 430],
                [220, 430],
                [270, 475],
                [270, 475],
            ].entries()) {
                a.body.reset(270, 430)
                t.body.reset(x, y)
                a.target = t
                b.body.reset(515, 300)
                v.body.reset(345, 300)
                b.target = v
                m.body.reset(410, 510)
                z.body.reset(410, 355)
                m.target = z
                if (i === 3) s.graphicsQuality.setPreset("high")
                if (i === 6) s.setManualGameSpeed(2)
                a.startAttack()
                if (i < 6) b.startAttack()
                for (let j = 0; j < (i < 6 ? 64 : 32); j++) {
                    if (i < 6 && j === 16) m.landAttack()
                    if (mode === "canvas" && i === 2 && j === 23) m.castAbility()
                    if (i === 5 && j === 31) s.graphicsQuality.setPreset("low")
                    tick(true)
                }
            }
            const wall = []
            if (mode === "canvas") {
                // b finished two cycles. Move the target out of the line just after each release.
                const land = b.landAttack.bind(b)
                for (let i = 0; i < 3; i++) {
                    b.body.reset(300, 390)
                    v.body.reset(520, 390)
                    b.target = v
                    b.landAttack = () => {
                        land()
                        v.body.reset(520, 265)
                        const p = s.projectiles.getChildren().at(-1),
                            stick = p.onHitWall.bind(p)
                        p.onHitWall = () => {
                            stick()
                            wall.push([step, p.frame.name, p.body.enable, p.active, !!p.light])
                        }
                    }
                    b.startAttack()
                    for (let j = 0; j < 54; j++) tick(i === 2)
                }
                if (wall.length !== 3 || wall.some(([, , enabled, active, lit]) => enabled || active || lit)) throw Error(JSON.stringify(wall))
            }
            count()
            s.clearFloor()
            tick()
            count()
            if (
                shots.length !== 16 + wall.length ||
                shots.slice(0, 16).some((o) => !o.contact || !o.disposed) ||
                resources.at(-1).projectiles ||
                resources.at(-1).fx
            )
                throw Error(JSON.stringify({ shots, resources }))
            return { frames, shots, resources, wall }
        },
        { label, mode, mutation },
    )
    writeFileSync(`/out/${label}-${mode}.json`, JSON.stringify(result))
    console.log(mode, result.shots.length, result.resources)
} finally {
    await browser.close()
}
