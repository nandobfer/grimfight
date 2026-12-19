import { chromium } from "playwright"
import { writeFileSync } from "node:fs"

const [, , label, mode] = process.argv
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
                    // Skip the unmeasured loading screens on software WebGL.
                    const render = this.scene.render.bind(this.scene)
                    this.scene.render = (...args) => {
                        if (window.capturing) render(...args)
                    }
                }
            },
        })
    })
    await page.goto("http://127.0.0.1:17147")
    for (const name of ["Jogar", "Torre Infinita", /Clássico/, "Masmorra"]) await page.getByRole("button", { name, exact: true }).click()
    await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam)
    const { frames, ...data } = await page.evaluate(
        async ({ label, mode }) => {
            game.loop.sleep()
            window.capturing = true
            const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
            const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
            const P = (await import(performance.getEntriesByType("resource").find((x) => x.name.includes("/phaser.js?")).name)).default
            const s = game.scene.getScene("Game")
            if (!!game.renderer.gl !== (mode === "webgl") || s.textures.exists("fx-vital-drain-source") !== (label !== "before"))
                throw Error("renderer/revision")
            if (mode === "canvas") s.applyArenaTheme({ theme: "celestial-temple", seed: 42 })
            s.graphicsQuality.setPreset("high")
            let seed = 147,
                step = 0,
                now = performance.now(),
                clock = Date.now()
            Date.now = () => clock
            Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
            P.Math.RND.sow(["147"])
            for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
            s.playerTeam.maxBoardWith = () => 6
            const names = ["arthas", "megumin", "skeleton_drainer", "skeleton_necromancer", "skeleton"]
            const positions = [
                [420, 460],
                [540, 480],
                [250, 290],
                [460, 260],
                [330, 350],
            ]
            const units = names.map((name, i) => {
                const u = i < 2 ? CharacterRegistry.create(name, s, String(i)) : MonsterRegistry.create(name, s)
                ;(i < 2 ? s.playerTeam : s.enemyTeam).add(u)
                u.refreshStats()
                return u
            })
            s.roundFlow.start()
            s.physics.world.setFPS(60)
            s.physics.world._elapsed = 0
            const [a, m, d, b, ally] = units,
                flights = [],
                frames = [],
                samples = [],
                events = [],
                timings = [],
                objects = new Set()
            units.forEach((u, i) => {
                u.update = () => u.updateCharUi()
                u.stopMoving()
                u.body.reset(...positions[i])
                u.health = u.maxHealth = 1e5
                u.target = i < 2 ? b : a
                if (u === ally) u.health = 5000
                const heal = u.heal.bind(u)
                u.heal = (...args) => {
                    events.push([step, i, args[0], "heal"])
                    return heal(...args)
                }
                const hit = u.takeDamage.bind(u)
                u.takeDamage = (...args) => {
                    const hp = u.health,
                        result = hit(...args)
                    events.push([step, i, args[0], args[2], args[5], hp - u.health])
                    return result
                }
            })
            const crop = document.createElement("canvas")
            crop.width = 480
            crop.height = 384
            const dt = 1000 / 60
            if (label === "traits") {
                const { ClericTrait } = await import("/src/game/systems/Traits/ClericTrait.ts")
                const { DeathEaterTrait } = await import("/src/game/systems/Traits/DeathEaterTrait.ts")
                const cleric = new ClericTrait([m.name]),
                    revive = new DeathEaterTrait([a.name])
                for (const [trait, unit] of [
                    [cleric, m],
                    [revive, a],
                ]) {
                    trait.activeStage = trait.maxStage
                    trait.applyModifier(unit)
                }
                a.die()
                const recipients = new Set()
                for (; step < 112; step++) {
                    clock += dt
                    game.step((now += dt), dt)
                    for (const o of s.children.list) if (o.texture?.key === "fx-soul-particles") recipients.add(o.x)
                    if (step % 4 === 0) {
                        crop.getContext("2d").drawImage(game.canvas, -144, -196)
                        frames.push(crop.toDataURL().split(",")[1])
                    }
                }
                if (!recipients.has(positions[0][0]) || !recipients.has(positions[1][0])) throw Error(`trait locations: ${[...recipients]}`)
                return { frames, events, positions, recipients: [...recipients] }
            }
            for (; step < 236; step++) {
                if (!step) {
                    d.startAttack()
                    b.startAttack()
                }
                if (step === 52) d.castAbility()
                if (step === 114) a.setVelocityX(-55)
                if (step === 132) {
                    b.castAbility()
                    for (const u of b.team.minions.getChildren()) u.update = () => u.updateCharUi()
                }
                for (const effect of [...a.statusEffects]) effect.update(dt * (step >= 200 ? 2 : 1))
                if (step === 86) {
                    m.landAttack()
                    m.castAbility()
                }
                if (step === 168) s.graphicsQuality.setPreset("low")
                if (step === 184) s.graphicsQuality.setPreset("normal")
                if (step === 200) s.setManualGameSpeed(2)
                if (step === 212) a.die()
                if (step === 228) {
                    s.changeState("idle")
                    s.disposeRoundResources()
                }
                clock += dt
                const start = performance.now()
                game.step((now += dt), dt)
                const elapsed = performance.now() - start
                if (step >= 60 && step < 200) timings.push(elapsed)
                for (const o of s.projectiles.getChildren())
                    if (o.texture.key === "deathbolt")
                        flights.push([
                            step,
                            units.indexOf(o.owner),
                            o.body.center.x,
                            o.body.center.y,
                            o.body.width,
                            o.x,
                            o.y,
                            o.scaleX,
                            o.anims.currentAnim.frameRate,
                        ])
                const parts = s.children.list.filter((o) =>
                    /^(fx-vital-drain-|fx-soul-particles|death_particles|deathbolt)/.test(o.texture?.key),
                )
                parts.forEach((o) => objects.add(o))
                const receiver = parts.find((o) => o.texture.key.endsWith("receiver"))
                if (
                    label === "after" &&
                    ((step >= 52 && step < 212) !== !!receiver ||
                        (receiver &&
                            (receiver.x !== d.x ||
                                receiver.y !== d.y - 18 ||
                                !parts.some((o) => o.texture.key.endsWith("source") && o.x === a.x && o.y === a.y - 16))))
                )
                    throw Error(`anchor ${step}`)
                if (step % 4 === 0) {
                    samples.push([
                        step,
                        d.casting,
                        units.indexOf(d.target),
                        d.x,
                        d.y,
                        ally.x,
                        a.x,
                        b.x,
                        b.y,
                        parts.filter((o) => o.visible).length,
                        objects.size,
                        s.lights.lights.length,
                        a.y,
                        ally.health,
                    ])
                    crop.getContext("2d").drawImage(game.canvas, -144, -196)
                    frames.push(crop.toDataURL().split(",")[1])
                }
            }
            if (!events.length || [...objects].some((o) => o.scene)) throw Error("damage/cleanup")
            return {
                frames,
                events,
                samples,
                positions,
                names,
                seed: 147,
                flights,
                rng: P.Math.RND.state(),
                timings,
                remaining: s.perRoundFx.getLength(),
            }
        },
        { label, mode },
    )
    const base = `/out/${label}-${mode}`
    frames.forEach((image, i) => writeFileSync(`${base}-${i}.png`, Buffer.from(image, "base64")))
    writeFileSync(`${base}.json`, JSON.stringify({ id: `${label}-${mode}-${Date.now()}`, ...data }))
    console.log(data.events, data.remaining)
} finally {
    await browser.close()
}
