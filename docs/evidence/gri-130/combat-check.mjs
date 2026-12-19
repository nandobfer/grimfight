import { chromium } from "playwright"
import { writeFileSync } from "node:fs"
const [, , label, mode] = process.argv
const browser = await chromium.launch({
    args: mode === "webgl" ? ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : ["--disable-webgl"],
})
try {
    const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
    page.setDefaultTimeout(420000)
    page.on("pageerror", console.error)
    await page.addInitScript(() => performance.setResourceTimingBufferSize(10000))
    await page.addInitScript(() =>
        Object.defineProperty(Object.prototype, "removeCanvas", {
            configurable: true,
            set(value) {
                Object.defineProperty(this, "removeCanvas", { value, configurable: true, writable: true })
                if (!this.scene || !this.anims || !this.textures) return
                window.game = this
                const render = this.scene.render
                this.scene.render = function (...args) {
                    if (window.draw) render.apply(this, args)
                }
            },
        }),
    )
    await page.goto(`http://127.0.0.1:${label === "before" ? 17130 : 17131}/`)
    await page.getByRole("button", { name: "Nova Masmorra" }).click()
    await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam)
    const { frames, ...data } = await page.evaluate(
        async ({ mode, label }) => {
            game.loop.sleep()
            const s = game.scene.getScene("Game")
            if (!!game.renderer.gl !== (mode === "webgl") || s.textures.exists("fx-flame-slash") !== (label === "after"))
                throw Error("revision/renderer")
            const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
            const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
            const { expandFandralFlameSlashBoundsForVisualSweep: expand } = await import("/src/game/creature/classes/FandralFlameSlash.ts")
            const P = (await import(performance.getEntriesByType("resource").find((x) => x.name.includes("/phaser.js?")).name)).default
            for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
            s.playerTeam.maxBoardWith = () => 5
            const units = ["fandral", "fandral", "megumin", "skeleton", "skeleton", "skeleton"].map((name, i) => {
                const u = i < 3 ? CharacterRegistry.create(name, s, String(i)) : MonsterRegistry.create(name, s)
                ;(i < 3 ? s.playerTeam : s.enemyTeam).add(u)
                u.refreshStats()
                return u
            })
            s.roundFlow.start()
            const [cat, other, mage, target, edge, outside] = units
            const frames = [],
                events = [],
                contacts = [],
                path = [],
                lights = [],
                seen = new Set()
            let clock = Date.now(),
                time = performance.now(),
                seed = 130,
                step = 0
            Date.now = () => clock
            P.Math.RND.sow(["130"])
            Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
            s.physics.world.setFPS(60)
            s.physics.world._elapsed = 0
            units.forEach((u, i) => {
                u.stopMoving()
                u.update = u.selfUpdate = () => {}
                u.body.reset(
                    ...[
                        [380, 510],
                        [320, 410],
                        [250, 465],
                        [380, 330],
                        [520, 330],
                        [540, 385],
                    ][i],
                )
                u.body.moves = false
                u.updateDepth()
                u.maxHealth = u.health = 10000
                u.target = target
                const take = u.takeDamage.bind(u)
                u.takeDamage = (...args) => {
                    const health = u.health
                    const result = take(...args)
                    events.push([step, i, args[5], args[0], health - u.health])
                    return result
                }
            })
            const feedback = []
            const hit = s.onHitFx.bind(s)
            s.onHitFx = (type, x, y, u) => {
                feedback.push([step, type, units.indexOf(u)])
                return hit(type, x, y, u)
            }
            const draw = cat.drawFlameSlash.bind(cat)
            cat.drawFlameSlash = (cells, bounds, dir, impact) => {
                const area = expand(bounds, dir, s.grid.cellW, s.grid.cellH)
                if (step < 40) {
                    for (const [u, gap] of [
                        [edge, 0],
                        [outside, 0.5],
                    ]) {
                        u.body.reset(u.x + area.maxX - u.body.x + gap, target.y + (gap ? 23 : -23))
                    }
                }
                draw(cells, bounds, dir, () => {
                    const gaps = [edge, outside].map(u => u.body ? u.body.x - area.maxX : null)
                    contacts.push([step, dir, area, ...gaps])
                    impact()
                })
            }
            const canvas = document.createElement("canvas")
            canvas.width = 540
            canvas.height = 400
            const dt = 1000 / 60
            if (mode === "edge") {
                const { x, y } = s.grid.cellToCenter(0, 3)
                target.body.reset(x, y)
                cat.body.reset(x, y + 55)
                cat.isInAttackRange = () => true
                s.graphicsQuality.lightBudget.setLimit(0)
                s.graphicsQuality.lightBudget.clear()
                const counters = []
                const add = s.tweens.addCounter.bind(s.tweens)
                s.tweens.addCounter = config => {
                    const tw = add(config)
                    if (config.ease === "Sine.easeInOut") counters.push(tw)
                    return tw
                }
                let lethalContact
                for (; step < 112; step++) {
                    if ([2, 20, 70].includes(step)) cat.castAbility()
                    if (step === 9) counters[0].stop()
                    if (step === 65) {
                        for (const enemy of [edge, outside]) s.enemyTeam.remove(enemy, true, true)
                        target.expireStatusEffects()
                        target.health = 1
                    }
                    // Observe the camera before the slash's one-shot render cleanup.
                    window.draw = step % 2 === (step >= 70 ? 1 : 0)
                    if (step >= 70 && window.draw) s.events.once("render", () => {
                        if (contacts.at(-1)?.[0] !== step) return
                        const slash = s.cameras.main.renderList.find(o => o.texture?.key === "fx-flame-slash")
                        if (s.state !== "idle" || target.active || cat.casting || (label === "after" && slash?.frame.name !== "flame-slash-6"))
                            throw Error(`lethal contact at ${step}: ${slash?.frame.name}, state=${s.state}, casting=${cat.casting}`)
                        if (slash) lethalContact = {step, frame: slash.frame.name}
                    })
                    clock += dt
                    game.step(time += dt, dt)
                    const sprites = s.children.list.filter(o => o.active && o.texture?.key === "fx-flame-slash")
                    if (lethalContact && sprites.length) throw Error("slash survived lethal render")
                    if (step >= 9 && step < 20 && (cat.casting || sprites.length)) throw Error("preparation cleanup")
                    for (const o of sprites) seen.add(o.frame.name)
                    if (window.draw) {
                        canvas.getContext("2d").drawImage(game.canvas, 0, -Math.round(y - 190))
                        frames.push(canvas.toDataURL().split(",")[1])
                    }
                }
                const cleanup = { state: s.state, casting: cat.casting, residual: s.perRoundFx.getLength() }
                if (cleanup.state !== "idle" || cleanup.casting || cleanup.residual || contacts.length !== 2) throw Error(JSON.stringify({cleanup,contacts}))
                if (label === "after" && !lethalContact) throw Error("missing lethal render")
                return { frames, seen: [...seen], events, contacts, feedback, cleanup, lethalContact }
            }
            for (; step < 550; step++) {
                if (step === 3 || step === 45) {
                    cat.body.reset(380, 520)
                    target.randomPointAround = () => ({ x: 380, y: 380 })
                    cat.isInAttackRange = () => false
                    cat.castAbility()
                }
                if (step === 48) for (const tween of s.tweens.getTweensOf(cat)) tween.stop()
                if (step === 60) {
                    if (cat.casting) throw Error("jump not released")
                    s.graphicsQuality.setPreset("low")
                    cat.isInAttackRange = () => true
                }
                if ([62, 94, 126, 158].includes(step)) {
                    cat.body.reset(...{ 62: [320, 330], 94: [380, 270], 126: [440, 330], 158: [380, 390] }[step])
                    cat.castAbility()
                }
                if (step === 150) s.graphicsQuality.setPreset("high")
                if (step === 158) {
                    other.isInAttackRange = () => true
                    other.castAbility()
                    mage.landAttack()
                }
                if (step === 169) mage.castAbility()
                if (step === 195) {
                    s.setManualGameSpeed(2)
                    cat.castAbility()
                }
                if (step === 214) s.setManualGameSpeed(1)
                for (const u of units) for (const status of u.statusEffects) status.update(dt * s.combatClock.speed)
                window.draw = step < 216 && step % (mode === "canvas" ? 2 : 4) === 0
                clock += dt
                game.step((time += dt), dt)
                if (step < 60) path.push([cat.x, cat.y, cat.casting])
                const sprites = s.children.list.filter((o) => o.active && o.texture?.key === "fx-flame-slash")
                for (const o of sprites) seen.add(o.frame.name)
                if (step >= 45 && step < 62 && sprites.length) throw Error("interrupted slash")
                if (window.draw) {
                    lights.push(s.lights.lights.length)
                    canvas.getContext("2d").drawImage(game.canvas, -114, -148)
                    frames.push(canvas.toDataURL().split(",")[1])
                }
            }
            s.changeState("idle")
            s.disposeRoundResources()
            if (s.perRoundFx.getLength() || cat.casting || contacts.length !== 6) throw Error(JSON.stringify(contacts))
            return { events, contacts, path, feedback, lights, frames, seen: [...seen] }
        },
        { mode, label },
    )
    const base = `/out/${label}-${mode}`
    frames.forEach((frame, i) => writeFileSync(`${base}-${i}.png`, Buffer.from(frame, "base64")))
    writeFileSync(`${base}.json`, JSON.stringify({ ...data, count: frames.length }))
    console.log(label, mode, data.contacts, data.events.length)
} finally {
    await browser.close()
}
