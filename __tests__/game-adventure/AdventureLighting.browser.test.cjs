const { test } = require("node:test")
const assert = require("node:assert/strict")
const { chromium } = require("playwright-core")

test("luz após física, presets e arqueiro na sala inspecionada", async (t) => {
    const dir = process.env.ADVENTURE_SHOTS
    const viewport = { width: 1920, height: 1080 }
    const browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] })
    const p = await browser.newPage({ viewport, recordVideo: dir ? { dir, size: viewport } : undefined })
    const errors = []
    p.on("pageerror", (e) => {
        errors.push(e.message)
        console.error(e.stack)
    })
    t.after(async () => {
        await p.close()
        if (dir) await p.video().saveAs(`${dir}/archer.webm`)
        await browser.close()
        assert.deepEqual(errors, [])
    })
    p.setDefaultTimeout(90000)
    await p.route("https://fonts.googleapis.com/**", (r) => r.abort())
    await p.goto(process.env.PREVIEW_URL || "http://localhost:6198", { waitUntil: "domcontentloaded" })
    await p.evaluate(async () => {
        const { EventBus } = await import("/src/game/tools/EventBus.ts")
        EventBus.on("game-ready", (scene) => {
            window.s = scene
            window.h = s.hero
        })
    })
    const click = (name) => p.getByRole("button", { name, exact: typeof name === "string" }).click()
    await click("Jogar")
    await click("Aventura")
    await click(/Laherce/i)
    await p.getByLabel("Seed", { exact: true }).fill("42")
    await click(/Iniciar aventura/i)
    await p.waitForFunction(() => window.h?.active)
    const room = await p.evaluate(() => {
        window.archer = s.enemyTeam.getChildren().find((u) => u.name === "skeleton_archer")
        window.hits = 0
        s.events.on("postupdate", () => {
            const l = s.lighting.light
            if (l && (l.x !== h.x || l.y !== h.y)) throw Error("Atraso na luz")
            if (s.projectiles.getChildren().some((q) => q.owner === archer && q.active)) hits++
        })
        return archer.control.spawn.id.split(":")[0]
    })
    const known = await p.evaluate(() => s.sight.explored.join(""))
    for (const preset of ["low", "normal", "high"]) {
        await p.evaluate((preset) => s.graphicsQuality.setPreset(preset), preset)
        await p.waitForFunction((preset) => s.game.renderer.type === 2 && !!s.lighting.light === (preset !== "low"), preset)
        assert.equal(await p.evaluate(() => s.sight.explored.join("")), known)
        if (dir) await p.screenshot({ path: `${dir}/${preset}.jpg` })
    }
    await p.keyboard.down("d")
    await p.waitForFunction(() => h.moving)
    await p.keyboard.up("d")
    await p.keyboard.press("Escape")
    await click(/Inspecionar/)
    await p.getByLabel("Ir para área").selectOption(room)
    await p.waitForFunction(() => s.encounter.phase === "playing" && archer.visible)
    await p.waitForFunction(() => hits > 0)
    const point = await p.evaluate(() => [(archer.x - s.view.x) * s.camera.zoom, (archer.y - s.view.y) * s.camera.zoom])
    await p.mouse.move(...point)
    await p.waitForFunction(() => h.health < h.maxHealth)
    if (dir) await p.screenshot({ path: `${dir}/archer.jpg` })
    await p.waitForTimeout(3000)
    t.diagnostic(`sala ${room}`)
})
