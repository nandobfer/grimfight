import { chromium } from "playwright"
import { writeFileSync } from "node:fs"

const [, , label, mode = "canvas"] = process.argv
const browser = await chromium.launch({
    args: mode === "canvas" ? ["--disable-webgl"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
})
try {
    const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
    page.on("pageerror", console.error)
    page.setDefaultTimeout(240000)
    await page.addInitScript(() => performance.setResourceTimingBufferSize(8000))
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
    await page.goto(label === "before" ? "http://localhost:17625" : "http://localhost:17626")
    await page.getByRole("button", { name: "Nova Masmorra" }).click()
    await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam)
    const { frames, ...data } = await page.evaluate(
        async ({ label, mode }) => {
            game.loop.sleep()
            const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
            const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
            const P = (await import(performance.getEntriesByType("resource").find((x) => x.name.includes("/phaser.js?")).name)).default
            const s = game.scene.getScene("Game")
            s.graphicsQuality.setPreset(mode === "canvas" ? "low" : "normal")
            if (mode === "canvas") s.applyArenaTheme({ theme: "frozen-cathedral", seed: 42 })
            if (!!game.renderer.gl !== (mode === "webgl") || s.textures.exists("fx-wind-razor") !== (label === "after"))
                throw Error("renderer/revision")
            for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
            s.playerTeam.maxBoardWith = () => 5
            const units = ["chichi", "chichi", "chichi", "iago", "skeleton", "skeleton"].map((name, i) => {
                const u = i < 4 ? CharacterRegistry.create(name, s, String(i)) : MonsterRegistry.create(name, s)
                if (i < 3) u.levelUpTo(i + 1)
                ;(i < 4 ? s.playerTeam : s.enemyTeam).add(u)
                u.refreshStats()
                return u
            })
            s.roundFlow.start()
            let seed = 126,
                clock = Date.now(),
                time = performance.now(),
                step = 0,
                peak = 0
            Date.now = () => clock
            Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
            P.Math.RND.sow(["126"])
            s.physics.world.setFPS(60)
            s.physics.world._elapsed = 0
            const events = [],
                frames = [],
                samples = [],
                flight = []
            const [front, mid, back, ally, enemy, far] = units
            units.forEach((u, i) => {
                u.update = () => {}
                u.stopMoving()
                u.body.reset(
                    ...[
                        [230, 400],
                        [390, 465],
                        [520, 525],
                        [300, 520],
                        [370, 368],
                        [435, 305],
                    ][i],
                )
                u.boardX = u.x
                u.boardY = u.y
                u.target = enemy
                u.maxHealth = 10000
                u.health = i === 3 ? 1000 : 10000
                u.critChance = 0
                for (const method of ["heal", "takeDamage"]) {
                    const original = u[method].bind(u)
                    u[method] = (...args) => {
                        events.push([step, i, method, args[0], args[1]?.source ?? args[5]])
                        return original(...args)
                    }
                }
            })
            for (const [i, u] of [front, mid, back].entries()) {
                const spawn = u.randomPointAround.bind(u)
                u.randomPointAround = () => {
                    spawn()
                    return [
                        { x: 317, y: 379 },
                        { x: 404, y: 395 },
                        { x: 520, y: 525 },
                    ][i]
                }
                u.getPlacement = () => ["front", "middle", "back"][i]
                u.castAbility()
                u.clone.update = () => {}
            }
            mid.clone.target = far
            mid.clone.body.reset(404, 395)
            s.tweens.killTweensOf(mid.clone)
            mid.clone.randomPointAround = () => ({ x: 400, y: 485 })
            ally.setVelocityX(31)
            const canvas = document.createElement("canvas")
            canvas.width = 520
            canvas.height = 360
            const dt = 1000 / 60,
                limit = 340
            const keys = new Set(),
                endpoints = []
            for (; step < limit; step++) {
                if (step === 23 || step === 100 || step === 180) {
                    mid.landAttack()
                    front.landAttack()
                    back.landAttack()
                }
                if (step === 128) ally.setVelocityX(-31)
                back.clone?.healerUpdate()
                for (const u of units) for (const effect of u.statusEffects) effect.update(dt)
                window.draw =
                    (step % (mode === "canvas" ? 4 : 12) === 0 && (step < 128 || step >= 292)) ||
                    (mode === "canvas" && step >= 54 && step < 60)
                clock += dt
                game.step((time += dt), dt)
                const shot = s.children.list.find((o) => o.active && o.fire && ["wind2", "fx-wind-razor"].includes(o.texture?.key))
                if (shot) flight.push([step, shot.x, shot.y, shot.body.center.x, shot.body.center.y, shot.body.width])
                const active = s.children.list.filter((o) => o.visible && /^(wind2?$|fx-(ki-|wind-|renewing-))/.test(o.texture?.key))
                if (label === "after" && back.clone?.soothingMist) {
                    const beam = back.clone.soothingMist
                    if (
                        beam.source.x !== back.clone.x ||
                        beam.receiver.x !== ally.x ||
                        beam.source.y !== back.clone.y - 18 ||
                        beam.receiver.y !== ally.y - 18
                    )
                        throw Error("stale channel")
                    if (window.draw) endpoints.push([step, beam.source.x, beam.source.y, beam.receiver.x, beam.receiver.y])
                }
                if (shot?.light && label === "after" && (shot.x !== shot.light.x || shot.y !== shot.light.y)) throw Error("light lag")
                peak = Math.max(peak, active.length)
                active.forEach((o) => keys.add(o.texture.key))
                if (window.draw) {
                    samples.push([step, ally.x, back.clone?.soothingMist?.active, active.map((o) => o.frame.name)])
                    canvas.getContext("2d").drawImage(game.canvas, -126, -218)
                    frames.push(canvas.toDataURL().split(",")[1])
                }
            }
            if (
                !flight.length ||
                !events.length ||
                back.clone ||
                new Set(samples.map((a) => a[1])).size < 2 ||
                keys.size < (label === "after" ? 7 : 2)
            )
                throw Error(
                    JSON.stringify({
                        keys: [...keys],
                        flight: flight[0],
                        clone: !!back.clone,
                        position: ally.x,
                        hits: events.filter((e) => e[4] === "Ki Orb"),
                    }),
                )
            s.disposeRoundResources()
            const remaining = s.projectiles.getLength() + s.perRoundFx.getLength()
            const comparison = events.slice()
            // Separate interruption scenario, after recording the matched comparison.
            const interruptions = []
            if (label === "after" && mode === "canvas") {
                const advance = () => {
                    clock += dt
                    game.step((time += dt), dt)
                }
                const mark = (event) => {
                    interruptions.push({ event, speed: s.time.timeScale, overtime: s.battleTimer.isOvertime })
                    frames.push(canvas.toDataURL().split(",")[1])
                }
                const draw = () => {
                    window.draw = true
                    advance()
                    canvas.getContext("2d").drawImage(game.canvas, -126, -218)
                }
                s.setManualGameSpeed(2)
                s.graphicsQuality.setPreset("high")
                ally.setVelocityX(0)
                back.castAbility()
                const healer = back.clone
                healer.update = () => {}
                healer.target = ally
                healer.healerUpdate()
                const previous = healer.soothingMist
                draw()
                mark("accelerated")
                ally.health = ally.maxHealth
                front.health = 200
                healer.healerUpdate()
                healer.healerUpdate()
                draw()
                if (previous.active || healer.soothingMist?.target !== front) throw Error("retarget")
                mark("retarget")
                s.setManualGameSpeed(1)
                s.roundFlow.tick(s.battleTimer.remainingMs + 1)
                if (!s.battleTimer.isOvertime) throw Error("overtime")
                for (const phase of ["pending", "launched"]) {
                    mid.castAbility()
                    mid.clone.update = () => {}
                    mid.clone.target = far
                    mid.clone.randomPointAround = () => ({ x: 400, y: 485 })
                    mid.landAttack()
                    const orb = s.children.list.find(o => o.texture?.key === "fx-wind-razor")
                    if (!orb?.visible || orb.active) throw Error("preparation")
                    if (phase === "launched") {
                        for (let i=0; i<60 && !orb.active; i++) advance()
                        if (!orb.active) throw Error("no launch")
                    }
                    mid.destroyClone()
                    draw()
                    if (orb.active !== (phase === "launched") || (phase === "pending" && orb.scene)) throw Error(phase)
                    mark(phase)
                }
                s.disposeRoundResources()
                if (healer.soothingMist || s.projectiles.getLength() || s.perRoundFx.getLength()) throw Error("cleanup")
            }
            return {
                events: comparison,
                flight,
                samples,
                frames,
                endpoints,
                peak,
                keys: [...keys],
                remaining, interruptions,
            }
        },
        { label, mode },
    )
    const base = `/out/${label}-${mode}`
    frames.forEach((image, i) => writeFileSync(`${base}-${i}.png`, Buffer.from(image, "base64")))
    writeFileSync(`${base}.json`, JSON.stringify(data, null, 2))
    console.log(data.flight[0], data.events.length, data.keys, data.remaining)
} finally {
    await browser.close()
}
