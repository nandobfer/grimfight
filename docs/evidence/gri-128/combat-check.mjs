import { chromium } from "playwright"
import { writeFileSync } from "node:fs"

const [, , label, mode] = process.argv
const browser = await chromium.launch({
    args: mode === "canvas" ? ["--disable-webgl"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
})
try {
    const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
    page.setDefaultTimeout(240000)
    page.on("pageerror", console.error)
    // Capture the real Phaser game as in GRI-125, without a debug hook in production.
    await page.addInitScript(() =>
        Object.defineProperty(Object.prototype, "removeCanvas", {
            configurable: true,
            set(value) {
                Object.defineProperty(this, "removeCanvas", { value, writable: true, configurable: true })
                if (this.scene && this.anims && this.textures) {
                    window.game = this
                    const render = this.scene.render
                    this.scene.render = function (...args) {
                        if (window.draw) render.apply(this, args)
                    }
                }
            },
        }),
    )
    await page.goto(`http://127.0.0.1:${label === "before" ? 18129 : 18128}`)
    await page.getByRole("button", { name: "Nova Masmorra" }).click()
    await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam)
    const { frames, ...data } = await page.evaluate(
        async ({ label, mode }) => {
            game.loop.sleep()
            const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
            const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
            const P = (await import(performance.getEntriesByType("resource").find((x) => x.name.includes("/phaser.js?")).name)).default
            const s = game.scene.getScene("Game"),
                key = "fx-melisandre-fire-aura"
            if (!!game.renderer.gl !== (mode === "webgl") || s.textures.exists(key) !== (label === "after"))
                throw Error("revision/renderer")
            for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
            s.playerTeam.maxBoardWith = () => 5
            const units = ["melisandre", "frank", "vania", "megumin", "melo", "skeleton", "skeleton"].map((name, i) => {
                const u = i < 5 ? CharacterRegistry.create(name, s, String(i)) : MonsterRegistry.create(name, s)
                ;(i < 5 ? s.playerTeam : s.enemyTeam).add(u)
                return u
            })
            s.roundFlow.start()
            let seed = 128,
                time = performance.now(),
                step = 0,
                peak = 0
            Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
            P.Math.RND.sow(["128"])
            s.physics.world.setFPS(60)
            s.physics.world._elapsed = 0
            const [caster, front, archer, mage, , enemy] = units,
                events = [],
                frames = [],
                timing = []
            let rollSeed = 128
            units.forEach((u, i) => {
                u.stopMoving()
                u.update = () => {
                    u.updateDepth()
                    u.updateCharUi()
                }
                u.body.reset(
                    ...[
                        [216, 506],
                        [290, 408],
                        [390, 442],
                        [482, 427],
                        [553, 490],
                        [334, 307],
                        [480, 310],
                    ][i],
                )
                u.maxHealth = 10000
                u.health = [9500, 4300, 5100, 6100, 8800, 9900, 9800][i]
                u.target = enemy
                u.critChance = 0
                // Keep damage rolls independent of camera effects and renderer-specific draws.
                const roll = u.calculateDamage.bind(u)
                u.calculateDamage = (...args) => {
                    const ambient = Math.random
                    Math.random = () => (rollSeed = (Math.imul(rollSeed, 1664525) + 1013904223) >>> 0) / 4294967296
                    try {
                        return roll(...args)
                    } finally {
                        Math.random = ambient
                    }
                }
                const damage = u.takeDamage.bind(u)
                u.takeDamage = (value, attacker, type, crit, emit, source, ...rest) => {
                    const result = damage(value, attacker, type, crit, emit, source, ...rest)
                    events.push([step, i, units.indexOf(attacker), type, source, value, result, u.health])
                    return result
                }
            })
            const canvas = document.createElement("canvas")
            canvas.width = 480
            canvas.height = 340
            for (; step < 246; step++) {
                if (step === 6 || step === 174) caster.castAbility()
                if (step === 6) {
                    front.setVelocity(86, -35)
                    archer.setVelocity(-60, -35)
                    mage.setVelocity(10, -10)
                }
                if (step === 64) for (const u of units) u.stopMoving()
                if (step === 24 || step === 78) caster.landAttack()
                if (step === 34) mage.castAbility()
                if ([30, 52, 91, 170].includes(step)) front.onHit(enemy)
                if (step === 72) {
                    s.setManualGameSpeed(2)
                    s.graphicsQuality.setPreset("high")
                }
                if (step === 102) {
                    s.setManualGameSpeed(1)
                    s.graphicsQuality.setPreset("low")
                }
                if (step === 186) caster.castAbility()
                if (step === 198) archer.die()
                if (step === 207) caster.die()
                if (step === 210) front.onHit(enemy)
                if (step === 220) {
                    s.changeState("idle")
                    s.disposeRoundResources()
                }
                if (step === 120) game.pause()
                if (step === 126) game.resume()
                const paused = game.isPaused
                window.draw = step % (mode === "canvas" ? 3 : 9) === 0
                if (!paused) {
                    for (const u of units) u.status.tick(((step >= 72 && step < 102 ? 2 : 1) * 1000) / 60)
                    game.step((time += 1000 / 60), 1000 / 60)
                }
                const active = units.flatMap((u, i) =>
                    [...u.statusEffects]
                        .filter((e) => e.aura)
                        .map((e) => {
                            const o = e.aura.sprite ?? e.aura.graphic
                            if (!o.active || (label === "after" && (o.x !== u.x || o.y !== u.y - 18 || o.depth !== u.depth + 2)))
                                throw Error(`follow ${step}:${i}`)
                            return [i, u.attackSpeed, e.totalTimePassed]
                        }),
                )
                const sprites = s.children.list.filter((o) => o.texture?.key === key)
                if (label === "after" && sprites.length !== active.length) throw Error("leak")
                peak = Math.max(peak, active.length)
                if ([0, 6, 72, 102, 119, 125, 126, 165, 174, 186, 198, 207, 221, 245].includes(step))
                    timing.push({
                        step,
                        active,
                        frames: sprites.map((o) => o.frame.name),
                        listeners: front.listenerCount("afterAttack"),
                        follow: s.events.listenerCount("postupdate"),
                        preset: s.graphicsQuality.preset,
                    })
                if (window.draw) {
                    if (!paused) canvas.getContext("2d").drawImage(game.canvas, -144, -216)
                    frames.push(canvas.toDataURL().split(",")[1])
                }
            }
            return { events, frames, peak, timing }
        },
        { label, mode },
    )
    const base = `/out/${label}-${mode}`
    frames.forEach((f, i) => writeFileSync(`${base}-${i}.png`, Buffer.from(f, "base64")))
    writeFileSync(`${base}.json`, JSON.stringify({ ...data, count: frames.length }))
    console.log(label, mode, data.peak, data.events)
} finally {
    await browser.close()
}
