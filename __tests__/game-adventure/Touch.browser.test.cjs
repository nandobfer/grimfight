const { fillSeed } = require("./lobbyBrowser.cjs")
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
    await fillSeed(page, "42")
    await button("Iniciar aventura").tap()
    const {zone}=require('./inventoryCanvas.cjs')
    await page.waitForFunction(()=>window.s?.geometry.interaction.near?.label==='Abrir porta')
    const action = zone(page,'interact')
    await action.waitFor()
    const cdp = await page.context().newCDPSession(page)
    const points = [{id:1,x:110,y:270},{id:2,x:630,y:290}]
    const send = (type,touchPoints) => cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
    await send('touchStart',points)
    await send('touchMove',points.map(p=>({...p,x:p.x+40})))
    const r = await action.boundingBox()
    const buttonPoint = [{id:3,x:r.x+r.width/2,y:r.y+r.height/2}]
    await send('touchStart',buttonPoint)
    assert.ok(await page.evaluate(()=>door.available()))
    await send('touchEnd',buttonPoint)
    await page.waitForFunction(() => door.open, null, { timeout: 5000 })
    assert.ok(await page.evaluate(() => s.encounter.command.moveX > 0 && s.encounter.command.aimX > 0))
    await cdp.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] })
    await page.waitForFunction(() => !s.encounter.command.moveX && !s.encounter.command.aimX)
})
