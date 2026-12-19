import { chromium } from "playwright"
import { writeFileSync } from "node:fs"
const [, , label, mode = "canvas"] = process.argv
const browser = await chromium.launch({
    args: mode === "canvas" ? ["--disable-webgl"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
})
try {
    const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
    page.on("pageerror", console.error)
    await page.addInitScript(() => performance.setResourceTimingBufferSize(5000))
    page.setDefaultTimeout(150000)
    await page.goto(`http://127.0.0.1:${label === "before" ? 18149 : 18148}/`)
    await page.evaluate(async () => {
        const { default: start } = await import("/src/game/main.ts")
        const { readConfiguration } = await import("/src/game/systems/Run/RunConfiguration.ts")
        window.g = start(document.body.appendChild(document.createElement("div")), {
            kind: "new",
            configuration: readConfiguration({}).value,
        })
    })
    await page.waitForFunction(() => window.g?.scene.getScene("Game")?.playerTeam, null, { timeout: 90000 })
    const { images, ...data } = await page.evaluate(
        async ({ label, mode }) => {
            g.loop.sleep()
            const s = g.scene.getScene("Game")
            if (!!g.renderer.gl !== (mode === "webgl")) throw Error("renderer")
            const { CharacterRegistry: C } = await import("/src/game/creature/CharacterRegistry.ts")
            const { MonsterRegistry: M } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
            const { EventBus } = await import("/src/game/tools/EventBus.ts")
            for (const team of [s.enemyTeam, s.playerTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
            const units = ["megumin", "helyna", "dranho", "skeleton_pyromancer", "skeleton"].map((name, i) => {
                const u = i < 3 ? C.create(name, s, String(i)) : M.create(name, s)
                ;(i < 3 ? s.playerTeam : s.enemyTeam).add(u)
                u.refreshStats()
                return u
            })
            s.roundFlow.start()
            const [target, , , caster] = units,
                events = [],
                images = [],
                casts = []
            let step = 0,
                time = performance.now(),
                seed = 148
            const P = (await import(performance.getEntriesByType("resource").find((x) => x.name.includes("/phaser.js?")).name)).default
            P.Math.RND.sow(["148"])
            const origin = Date.now()
            Date.now = () => origin + Math.floor(step * 1000 / 60)
            Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
            units.forEach((u, i) => {
                u.update = u.selfUpdate = u.withTargetUpdate = u.newTarget = () => {}
                u.stopMoving()
                u.body.reset(
                    ...[
                        [350, 456],
                        [440, 470],
                        [544.8, 400],
                        [340, 230],
                        [450, 245],
                    ][i]
                )
                u.updateDepth()
                u.health = u.maxHealth = 5000
                const hit = u.takeDamage.bind(u)
                u.takeDamage = (v, a, type, crit, emit, name, ...rest) => {
                    const hp = u.health
                    hit(v, a, type, crit, emit, name, ...rest)
                    events.push({ step, i, type, crit, name, loss: hp - u.health })
                }
            })
            caster.target = target
            target.target = caster
            const cast = (x, y) => {
                target.randomPointAround = () => ({ x, y })
                caster.castAbility()
                const fx = s.children.list.filter((o) => o.texture?.key.includes("pumpkin")).at(-1)
                const sample = () => [step, fx.frame.name, fx.scaleX, fx.displayWidth, s.combatClock.nowMs - born]
                const born = s.combatClock.nowMs,
                    log = { x: fx.x, y: fx.y, start: sample() }
                casts.push(log)
                fx.on("animationupdate", (_, f) => {
                    if (f.index === 24) log.arm = sample()
                })
                const resolve = fx.onExplode
                fx.onExplode = () => {
                    log.hit = sample()
                    resolve()
                }
                fx.once("destroy", () => (log.end = step))
                return fx
            }
            let cancel,
                peak = 0
            const render = g.scene.render.bind(g.scene)
            let draw = true
            g.scene.render = (...args) => {
                if (draw) render(...args)
            }
            for (step = 1; step <= 380; step++) {
                if (step === 4) caster.landAttack()
                if (step === 45) cast(340, 400)
                if (step === 182) {
                    cast(335, 402)
                    cast(446, 427)
                }
                if (step === 267) target.castAbility()
                if (step === 302) {
                    s.setGameSpeed(2)
                    cancel = cast(55, 430)
                }
                if (step === 337) cancel.anims.stop()
                if (mode === "webgl" && [1, 180, 301].includes(step))
                    EventBus.emit("ui-graphics-preset", step === 1 ? "high" : step === 180 ? "normal" : "low")
                draw = mode === "canvas" || [21, 94, 138, 144, 246, 278, 320, 345].includes(step)
                g.step((time += 1000 / 60), 1000 / 60)
                peak = Math.max(peak, s.lights.lights.length)
                if (mode === "canvas" ? step % 4 === 0 || step === 138 : draw)
                    images.push(g.canvas.toDataURL("image/jpeg", 0.94).split(",")[1])
            }
            // Isolated cast, paused in flight, with the second monster keeping the round alive.
            draw = false
            s.setGameSpeed(1)
            units[1].body.reset(650, 610)
            units[2].body.reset(650, 450)
            const last = cast(350, 456)
            for (; step <= 510; step++) {
                if (step === 391) {
                    s.scene.pause()
                    caster.active = false
                    caster.emit("died")
                }
                if (step === 411) s.scene.resume()
                g.step((time += 1000 / 60), 1000 / 60)
            }
            if (!casts.at(-1).hit || casts[3].hit || last.x !== 350) throw Error("death / cancellation")
            return { casts, events, images, peak, mode, label }
        },
        { label, mode }
    )
    writeFileSync(`${label}-${mode}.json`, JSON.stringify(data, null, 2) + "\n")
    images.forEach((img, i) => writeFileSync(`${label}-${mode}-${i}.jpg`, Buffer.from(img, "base64")))
    console.log(data.casts[0], data.events.length)
} finally {
    await browser.close()
}
