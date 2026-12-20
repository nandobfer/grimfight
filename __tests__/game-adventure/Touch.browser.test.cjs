const { test } = require("node:test")
const assert = require("node:assert/strict")
const { chromium } = require("playwright-core")

test("a third touch opens a real door without releasing movement or aim", async (t) => {
    const browser = await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--disable-webgl']})
    t.after(() => browser.close())
    const page = await browser.newPage({ hasTouch: true, viewport: { width: 844, height: 390 } })
    page.setDefaultTimeout(90000)
    await page.goto(process.env.PREVIEW_URL ?? "http://localhost:8080")
    await page.evaluate(async () => {
        const { EventBus } = await import("/src/game/tools/EventBus.ts")
        EventBus.once("game-ready", (scene) => {
            window.s = scene
            for (const enemy of s.enemyTeam.getChildren()) enemy.frozen = true
            window.door = s.geometry.doors.find((d) => d.bounds.width === 64 && !d.bounds.gate)
            const { x, y } = door.bounds
            s.hero.teleportTo(x - 70, y + 64)
            s.view = undefined
        })
    })
    const button = (name) => page.getByRole("button", { name, exact: typeof name === "string" })
    for (const name of ["Jogar", "Aventura", /Laherce/i]) await button(name).tap()
    await page.getByLabel("Seed", { exact: true }).fill("42")
    await button("Iniciar aventura").tap()
    const {zone}=require('./inventoryCanvas.cjs')
    await page.waitForFunction(()=>window.s?.geometry.interaction.near?.label==='Abrir porta')
    const action = zone(page,'interact')
    await action.waitFor()
    const cdp = await page.context().newCDPSession(page)
    const points = []
    for (const control of [zone(page,'move'), zone(page,'aim'), action]) {
        const r = await control.boundingBox()
        points.push({ id: points.length + 1, x: r.x + r.width * (control === action ? 0.5 : 0.8), y: r.y + r.height / 2 })
        if (control === action && process.env.PWA_SHOTS) await page.screenshot({ path: process.env.PWA_SHOTS + "/touch/door.jpg" })
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: points })
    }
    await page.waitForFunction(() => door.open, null, { timeout: 5000 })
    assert.ok(await page.evaluate(() => s.encounter.command.moveX > 0 && s.encounter.command.aimX > 0))
    await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] })
    await page.waitForFunction(() => !s.encounter.command.moveX && !s.encounter.command.aimX)
})
