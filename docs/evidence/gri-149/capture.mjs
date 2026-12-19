import { chromium } from "playwright"
import { writeFileSync } from "node:fs"
const label = process.argv[2]
const mode = process.argv[3] ?? "canvas"
const browser = await chromium.launch({
    args: mode === "canvas" ? ["--disable-gpu", "--disable-webgl"] : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
})
try {
    const page = await browser.newPage({
        viewport: { width: 1152, height: 768 },
        hasTouch: mode === "canvas",
        userAgent: mode === "canvas" ? "Android Mobile" : "Desktop",
    })
    page.on("pageerror", console.error)
    page.on("console", (m) => {
        if (m.text().startsWith("step")) console.log(m.text())
    })
    if (label === "before")
        await page.route(/\/monsters\/Slime\.ts(\?.*)?$/, (route) =>
            route.fulfill({ path: "base.js", contentType: "text/javascript" }),
        )
    await page.addInitScript(() => performance.setResourceTimingBufferSize(5000))
    await page.goto("http://127.0.0.1:19149/")
    await page.evaluate(async (mode) => {
        if (mode === "canvas") Object.defineProperty(navigator, "userAgent", { value: "Android Mobile" })
        const { default: start } = await import("/src/game/main.ts")
        const { readConfiguration } = await import("/src/game/systems/Run/RunConfiguration.ts")
        window.g = start(document.body.appendChild(document.createElement("div")), {
            kind: "new",
            configuration: readConfiguration({}).value,
        })
    }, mode)
    await page.waitForFunction(() => window.g?.scene.getScene("Game")?.playerTeam, null, { timeout: 300000 })
    const { images, ...log } = await page.evaluate(async (mode) => {
        g.loop.sleep()
        if (!!g.renderer.gl !== (mode === "webgl")) throw Error("renderer")
        const s = g.scene.getScene("Game")
        const { CharacterRegistry: C } = await import("/src/game/creature/CharacterRegistry.ts")
        const { MonsterRegistry: M } = await import("/src/game/creature/monsters/MonsterRegistry.ts")
        const { EventBus } = await import("/src/game/tools/EventBus.ts")
        const P = (await import(performance.getEntriesByType("resource").find((x) => x.name.includes("/phaser.js?")).name))
            .default
        for (const team of [s.enemyTeam, s.playerTeam]) for (const u of [...team.getChildren()]) team.remove(u, true, true)
        const hero = C.create("megumin", s, "1"),
            a = M.create("slime", s),
            b = M.create("slime", s)
        const guard = M.create("skeleton", s)
        s.playerTeam.add(hero)
        s.enemyTeam.add(a)
        s.enemyTeam.add(b)
        s.enemyTeam.add(guard)
        for (const u of [hero, a, b]) u.refreshStats()
        s.roundFlow.start()
        console.log("step start")
        let seed = 149,
            step = 0,
            time = performance.now()
        Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
        P.Math.RND.sow(["149"])
        const freeze = (u) => {
            u.update = u.selfUpdate = u.withTargetUpdate = u.newTarget = () => {}
            u.stopMoving()
        }
        b.makeBoss(b.calculateCR() * 4)
        for (const [u, x, y] of [
            [hero, 380, 510],
            [a, 280, 320],
            [b, 458, 335],
            [guard, 640, 200],
        ]) {
            freeze(u)
            u.teleportTo(x, y)
            u.updateDepth()
            u.health = u.maxHealth = 5000
        }
        a.target = b.target = hero
        hero.target = b
        const images = [],
            events = [],
            lifetimes = []
        const render = g.scene.render.bind(g.scene)
        let draw = false
        g.scene.render = (...args) => {
            if (draw) render(...args)
        }
        const splashes = () => s.perRoundFx.getChildren().filter((o) => o.texture?.key === "fx-slime-split-splash")
        const seen = new Set()
        for (step = 1; step <= 285; step++) {
            if (step % 20 === 1) console.log("step " + step)
            if ([1, 72, 143].includes(step))
                EventBus.emit("ui-graphics-preset", step === 1 ? "high" : step === 72 ? "normal" : "low")
            if (step === 1) {
                a.health = 2501
                a.takeDamage(2, hero, "true")
                console.log("step damage")
                b.castAbility()
                console.log("step cast")
            }
            if (step === 72) {
                a.castAbility()
                b.castAbility()
                hero.target = b
                hero.castAbility()
            }
            if (step === 90 || step === 143) s.setManualGameSpeed(2)
            if (step === 143) a.castAbility()
            if (step === 187) {
                a.health *= 0.7
                a.castAbility()
            }
            if (step === 230) b.castAbility()
            if (step === 242) s.resetFloor()
            if ([1, 72, 143, 187, 230, 242].includes(step)) {
                const units = s.enemyTeam.getChildren()
                for (const u of units) freeze(u)
                events.push({
                    step,
                    units: units.map((u) => [
                        u.x,
                        u.y,
                        u.scale,
                        u.health,
                        u.splitGeneration,
                        u.target === hero,
                        u.isInvulnerable,
                    ]),
                    rng: P.Math.RND.state(),
                })
                for (const fx of splashes())
                    if (!seen.has(fx)) {
                        seen.add(fx)
                        const entry = { step, x: fx.x, y: fx.y, scale: fx.scaleX, depth: fx.depth }
                        lifetimes.push(entry)
                        fx.once("destroy", () => (entry.end = step))
                    }
            }
            draw = mode === "canvas" ? step % 3 === 1 : [12, 81, 151, 190, 238, 245].includes(step)
            if (step < 4) console.log("step render " + step)
            g.step((time += 1000 / 60), 1000 / 60)
            if (draw) images.push(g.canvas.toDataURL("image/jpeg", 0.96).split(",")[1])
        }
        return { events, images, lifetimes, remaining: splashes().length }
    }, mode)
    writeFileSync(`${label}-${mode}.json`, JSON.stringify(log, null, 2))
    images.forEach((data, i) => writeFileSync(`${label}-${mode}-${i}.jpg`, Buffer.from(data, "base64")))
    console.log(
        mode,
        log.events.map((e) => e.units.length),
        log.lifetimes,
        log.remaining,
    )
    await page.close()
} finally {
    await browser.close()
}
