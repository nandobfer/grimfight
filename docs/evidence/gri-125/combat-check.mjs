import { chromium } from "playwright"
import { writeFileSync } from "node:fs"
const [, , label, mode = "canvas"] = process.argv
const lethal = process.argv[4] === "lethal"
const browser = await chromium.launch({
    args: mode === "canvas" ? ["--disable-webgl"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
})
try {
    const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
    page.setDefaultTimeout(360000)
    page.on("pageerror", console.error)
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
    await page.goto(label === "before" ? "http://127.0.0.1:17424/" : "http://127.0.0.1:17425/")
    await page.getByRole("button", { name: "Nova Masmorra" }).click()
    await page.waitForFunction(() => window.game?.scene.getScene("Game")?.playerTeam)
    await page.waitForTimeout(1800)
    const { frames, ...metrics } = await page.evaluate(
        async ({ label, mode, lethal }) => {
            game.loop.sleep()
            const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
            const { MonsterRegistry } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
            const P = (await import(performance.getEntriesByType("resource").find((x) => x.name.includes("/phaser.js?")).name)).default
            const s = game.scene.getScene("Game")
            if (!!game.renderer.gl !== (mode === "webgl") || s.textures.exists("fx-nature-heal") !== (label === "after"))
                throw Error("revision/renderer")
            for (const team of [s.playerTeam, s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
            s.playerTeam.maxBoardWith = () => 5
            const units = ["helyna", "helyna", "helyna", "rokmora", "dranho", ...Array(5).fill("skeleton")].map((name, i) => {
                const u = i < 5 ? CharacterRegistry.create(name, s, String(i)) : MonsterRegistry.create(name, s)
                if (i < 3) u.levelUpTo(i + 1)
                ;(i < 5 ? s.playerTeam : s.enemyTeam).add(u)
                u.refreshStats()
                return u
            })
            if (lethal) for (const extra of units.splice(6)) s.enemyTeam.remove(extra, true, true)
            s.roundFlow.start()
            const [human, cat, bear, rock, ally, prey, main] = units
            const events = [],
                frames = [],
                seen = new Set()
            let step = 0,
                peak = 0,
                lights = 0,
                time = performance.now(),
                seed = 125,
                clock = Date.now()
            Date.now = () => clock
            P.Math.RND.sow(["125"])
            Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
            s.physics.world.setFPS(60)
            s.physics.world._elapsed = 0
            let rollSeed = 125
            units.forEach((u, i) => {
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
                u.stopMoving()
                u.update = u.selfUpdate = () => {}
                u.body.reset(
                    ...[
                        [345, 500],
                        [250, 420],
                        [465, 391],
                        [525, 494],
                        [226, 487],
                        [245, 310],
                        [465, 317],
                        [410, 317],
                        [520, 317],
                        [604, 317],
                    ][i],
                )
                u.updateDepth()
                u.maxHealth = 10000
                u.health = i === 4 ? 2000 : 7000
                u.target = i < 2 ? prey : main
                if (i < 3) u.getPlacement = () => ["back", "middle", "front"][i]
                for (const key of ["heal", "takeDamage"]) {
                    const original = u[key]
                    u[key] = function (...args) {
                        events.push([step, i, key, args[0], key === "heal" ? args[1]?.source : args[5]])
                        return original.apply(this, args)
                    }
                }
            })
            const canvas = document.createElement("canvas")
            canvas.width = 520
            canvas.height = 340
            for (; step < 150; step++) {
                if (step === 4) {
                    cat.castAbility()
                    bear.castAbility()
                    cat.animator.idle()
                    bear.animator.idle()
                }
                if (!lethal && step === 9) {
                    human.castAbility()
                    human.landAttack()
                    ally.setVelocityX(100)
                }
                if (!lethal && step === 14) bear.landAttack()
                if (step === 22) {
                    cat.body.reset(245, 360)
                    if (lethal) {
                        prey.health = 1
                        // Run the lethal tick inside Phaser's update, after this step's timer dispatch.
                        // Applying it before game.step would run the next round's deferred clear first.
                        s.events.once("update", (now, delta) => {
                            cat.withTargetUpdate = () => {}
                            Object.getPrototypeOf(cat).update.call(cat, now, delta)
                            Object.getPrototypeOf(prey).selfUpdate.call(prey, delta)
                        })
                        // Observe the camera's actual draw list before the bite's render listener runs.
                        s.events.once("render", () => {
                            const bite = s.cameras.main.renderList.find((o) => o.texture?.key === "fx-rake-bite")
                            if (s.state !== "idle" || prey.active || bite?.frame.name !== "rake-bite-0")
                                throw Error(`lethal contact: ${s.state}, prey active=${prey.active}, frame=${bite?.frame.name}`)
                            seen.add(bite.frame.name)
                        })
                    } else cat.castRake()
                }
                if (step === 66) {
                    ally.setVelocityX(-75)
                    rock.emitChaliceAura()
                }
                if (step === 120) {
                    cat.returnToHuman()
                    bear.returnToHuman()
                    cat.animator.idle()
                    bear.animator.idle()
                }
                if (step === 137) {
                    s.changeState("idle")
                    s.disposeRoundResources()
                }
                for (const u of units) for (const status of u.statusEffects) status.update(1000 / 60)
                window.draw = lethal ? step === 22 : step % (mode === "canvas" ? 3 : 9) === 0
                clock += 1000 / 60
                game.step((time += 1000 / 60), 1000 / 60)
                const active = s.children.list.filter(
                    (o) =>
                        o.active &&
                        ["fog", "heal4", "fx-druid-mist", "fx-rake-bite", "fx-nature-heal", "fx-bear-cleave"].includes(o.texture?.key),
                )
                for (const o of active) {
                    seen.add(o.texture.key)
                    if (
                        o.texture.key === "fx-nature-heal" &&
                        (o.x !== o.target.x || o.y !== o.target.y || (o.light && (o.light.x !== o.x || o.light.y !== o.y)))
                    )
                        throw Error("tracking")
                }
                peak = Math.max(peak, active.length)
                lights = Math.max(lights, s.lights.lights.length)
                if (step >= 137 && active.length) throw Error("cleanup")
                if (window.draw) {
                    canvas.getContext("2d").drawImage(game.canvas, -124, -230)
                    frames.push(canvas.toDataURL().split(",")[1])
                    if (lethal) {
                        if (!seen.has("rake-bite-0") || active.some((o) => o.texture.key === "fx-rake-bite"))
                            throw Error("missing contact or sprite not disposed after rendering")
                        break
                    }
                }
            }
            return { frames, events, peak, lights, seen: [...seen] }
        },
        { label, mode, lethal },
    )
    const base = `/out/${lethal ? "lethal" : label}-${mode}`
    frames.forEach((data, i) => writeFileSync(`${base}-${i}.png`, Buffer.from(data, "base64")))
    writeFileSync(`${base}.json`, JSON.stringify({ ...metrics, count: frames.length }, null, 2))
    console.log(metrics)
} finally {
    await browser.close()
}
