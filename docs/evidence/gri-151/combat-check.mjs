import { chromium } from "playwright"
import { writeFileSync } from "node:fs"

const [, , label, mode] = process.argv
const browser = await chromium.launch({
    args: mode === "canvas" ? ["--disable-webgl"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
})
try {
    const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
    page.on("pageerror", console.error)
    page.setDefaultTimeout(90000)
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
    await page.goto(`http://127.0.0.1:${process.env.PORT || 17151}`)
    for (const name of ["Jogar", "Torre Infinita", /Clássico/, "Masmorra"]) await page.getByRole("button", { name, exact: true }).click()
    await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam)
    const { frames, ...data } = await page.evaluate(
        async ({ label, mode, geometry }) => {
            game.loop.sleep()
            const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
            const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
            const P = (await import(performance.getEntriesByType("resource").find((x) => x.name.includes("/phaser.js?")).name)).default
            const s = game.scene.getScene("Game")
            if (!!game.renderer.gl !== (mode === "webgl") || s.textures.exists("fx-death-skull") !== (label === "after"))
                throw Error("renderer/revision")
            if (mode === "canvas") s.applyArenaTheme({ theme: "celestial-temple", seed: 42 })
            s.graphicsQuality.setPreset("high")
            let seed = 151,
                now = performance.now(),
                clock = Date.now(),
                step = 0
            Date.now = () => clock
            Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
            P.Math.RND.sow(["151"])
            for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
            s.playerTeam.maxBoardWith = () => 8
            const names = ["arthas", "zairon", "melo", "jacrost", "nala", "helyna", "megumin", "skeleton"]
            const positions = [
                [352, 380],
                [254, 460],
                [378, 484],
                [506, 462],
                [470, 352],
                [240, 334],
                [560, 310],
                [380, 244],
            ]
            const units = names.map((name, i) => {
                const u = i < 7 ? CharacterRegistry.create(name, s, String(i)) : MonsterRegistry.create(name, s)
                ;(i < 7 ? s.playerTeam : s.enemyTeam).add(u)
                return u
            })
            s.playerTeam.resetTraits()
            s.roundFlow.start()
            s.physics.world.setFPS(60)
            s.physics.world._elapsed = 0
            const [a, z, c, j, n, h, m, b] = units,
                frames = [],
                samples = [],
                events = [],
                timings = [],
                seen = new Set()
            units.forEach((u, i) => {
                u.update = () => u.updateCharUi()
                u.stopMoving()
                u.body.reset(...positions[i])
                u.target = i < 7 ? b : a
                for (const e of ["died", "revived", "gain-shield", "healed", "damage-taken"])
                    u.on(e, (v) => events.push([step, i, e, typeof v === "number" ? v : null]))
            })
            b.maxHealth = b.health = 100000
            const crop = document.createElement("canvas"),
                dt = 1000 / 60
            if (geometry) {
                const body = []
                const measure = (phase) => {
                    game.step((now += dt), dt)
                    body.push({ phase, form: h.druidForm, scale: h.scaleX, width: h.body.width, height: h.body.height })
                }
                measure("human")
                h.health = h.maxHealth * 0.1
                h.takeDamage(1, b, "true")
                measure("threat")
                h.getPlacement = () => "front"
                h.health = 1
                h.castAbility(0) // Keep Regrowth from ending threat in the same step.
                measure("bear")
                h.heal(h.maxHealth, { healer: c, source: "test" })
                measure("healed")
                h.returnToHuman()
                measure("return")
                return { frames, body }
            }
            crop.width = 480
            crop.height = 384
            for (; step < 180; step++) {
                if ([0, 58, 130].includes(step)) {
                    n.health = n.maxHealth * 0.1
                    n.takeDamage(1, b, "true")
                    n.setVelocityX(-24)
                }
                if (step === 4) a.die()
                if (step === 16 || step === 100) {
                    m.landAttack()
                    m.castAbility()
                }
                if (step === 40 || step === 104) n.heal(n.maxHealth, { healer: c, source: "test" })
                if (step === 44) s.graphicsQuality.setPreset("low")
                if (step === 88) s.graphicsQuality.setPreset("normal")
                if (step === 96) s.setManualGameSpeed(2)
                if (step === 128) a.die()
                if (step === 172) {
                    s.changeState("idle")
                    s.disposeRoundResources()
                }
                clock += dt
                const start = performance.now()
                game.step((now += dt), dt)
                timings.push(performance.now() - start)
                const effects = s.children.list.filter((o) =>
                    /^(fx-soul-particles|death_particles|fx-death-skull|fx-feral-threat)$/.test(o.texture?.key),
                )
                for (const o of effects)
                    if (!seen.has(o)) {
                        seen.add(o)
                        events.push([step, o.texture.key.replace("death_particles", "fx-death-skull"), o.x, o.y, o.scaleX])
                    }
                if (step % 4 === 0) {
                    samples.push([
                        step,
                        a.active,
                        a.shield,
                        a.canBeTargeted,
                        a.attackDamage,
                        a.abilityPower,
                        c.maxHealth,
                        j.attackDamage,
                        n.health,
                        n.x,
                        n.scaleX,
                        n.body.width,
                        n.body.height,
                        s.lights.lights.length,
                        effects.length,
                    ])
                    crop.getContext("2d").drawImage(game.canvas, -144, -160)
                    frames.push(crop.toDataURL().split(",")[1])
                }
            }
            if ([...seen].some((o) => o.scene) || !events.some((e) => e[2] === "revived")) throw Error(JSON.stringify(events))
            const result = {
                frames,
                events: events.slice(),
                samples,
                timings,
                rng: P.Math.RND.state(),
                remaining: s.perRoundFx.getLength(),
            }
            if (label === "after" && mode === "canvas") {
                const { DeathSkullFx } = await import("/src/game/fx/DeathSkullFx.ts")
                const { FeralThreatFx } = await import("/src/game/fx/FeralThreatFx.ts")
                const { necromancyVisuals } = await import("/src/game/fx/visual/EffectVisualRegistry.ts")
                const { clip } = necromancyVisuals.skull.atlas(s.textures)
                const length = (clip.count * 1000) / clip.fps
                result.speedChecks = []
                const baseline = s.events.listenerCount("postupdate")
                for (const speed of [1, 2, "switch"]) {
                    s.setGameSpeed(speed === 2 ? 2 : 1)
                    const skull = new DeathSkullFx(s, 250, 250),
                        marker = FeralThreatFx.play(n)
                    let elapsed = 0,
                        ticks = 0
                    while (skull.active && ticks < 60) {
                        if (ticks === 5) {
                            const snapshot = () => [skull, marker].map((o) => o.frame.name).join(",")
                            const prior = snapshot()
                            s.sys.pause()
                            for (let i = 0; i < 8; i++) game.step((now += dt), dt)
                            if (snapshot() !== prior) throw Error("animation advanced in pause")
                            s.sys.resume()
                            if (speed === "switch") s.setGameSpeed(2)
                        }
                        elapsed += dt * s.anims.globalTimeScale
                        game.step((now += dt), dt)
                        ticks++
                    }
                    if (Math.abs(elapsed - length) > 2 * dt + 0.001 || !marker.active) throw Error(`clock ${speed} ${elapsed}`)
                    s.disposeRoundResources()
                    if (marker.scene || s.events.listenerCount("postupdate") !== baseline) throw Error("leaked marker")
                    result.speedChecks.push({ speed, ticks, elapsed })
                }
                s.setGameSpeed(1)
            if (!s.roundFlow.start()) throw Error(`round restart: ${s.state}`)
            z.castAbility()
                const summon = z.team.minions.getChildren()[0]
                summon.update = () => summon.updateCharUi()
                const start = events.length
                summon.die()
                const keys = () => s.children.list.filter((o) => o.active).map((o) => o.texture?.key)
                if (!keys().includes("fx-death-skull") || keys().includes("fx-soul-particles")) throw Error("summoned death")
            let ticks = 0
            while (!summon.active && ticks < 120) {
                game.step((now += dt), dt)
                ticks++
            }
            if (!summon.active || !keys().includes("fx-soul-particles")) throw Error(JSON.stringify({name:summon.name,active:summon.active,state:s.state,live:!!summon.scene,ticks,keys:keys().filter(k=>k?.includes('fx-')),time:s.time.timeScale}))
                result.summon = { name: summon.name, shield: summon.shield, protected: !summon.canBeTargeted, events: events.slice(start) }
            }
            return result
        },
        { label, mode, geometry: process.argv[4] === "geometry" },
    )
    const base = `/pw/out/${label}-${data.body ? "geometry" : mode}`
    frames.forEach((image, i) => writeFileSync(`${base}-${i}.png`, Buffer.from(image, "base64")))
    writeFileSync(`${base}.json`, JSON.stringify(data))
    if (data.body) console.table(data.body)
    else console.log(data.events, data.remaining)
} finally {
    await browser.close()
}
