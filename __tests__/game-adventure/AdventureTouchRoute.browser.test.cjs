const test = require("node:test")
const assert = require("node:assert/strict")
const { party, click, wait, shot } = require("./economyBrowser.cjs")
const controls = require("./touchControls.cjs")
const { zone } = require("./inventoryCanvas.cjs")
process.env.EXPEDITION_PREVIEW = "1"
test("contextual chest, loot, shop, recruit, gate and stairs", async (t) => {
    const [p] = await party(t, "touch-context")
    await p.setViewportSize({ width: 844, height: 390 })
    const { tap, send, pause } = await controls(p)
    // The DOM preview panel sits in the bottom-right corner, where the action anchors beside the aim pad.
    const overlay = (visibility) =>
        p.evaluate((v) => document.querySelectorAll(".MuiPaper-root").forEach((e) => (e.style.visibility = v)), visibility)
    const action = async (verb) => {
        await wait(p, (v) => s.adventureHud.zones.some((z) => z.target?.verb === v), verb)
        assert.equal(await zone(p, "interact").innerText(), verb)
        await pause()
        await overlay("hidden")
        await tap()
        await overlay("")
    }
    await p.evaluate(() => {
        for (const e of s.enemyTeam.getChildren()) e.frozen = true
        const { x, y } = s.economy.layout.chests[0]
        h.teleportTo(x, y + 48)
        s.view = undefined
    })
    await action("Abrir")
    await wait(p, () => ec.market.ground.length)
    await p.evaluate(() => {
        const { x, y } = ec.market.ground[0]
        h.teleportTo(x, y)
        s.view = undefined
    })
    await action("Coletar")
    await wait(p, () => ec.wallet.gold > 0)
    await p.evaluate(() => {
        const { x, y } = s.economy.layout.shop
        h.teleportTo(x, y + 64)
        s.view = undefined
    })
    await action("Negociar")
    await wait(p, () => ec.panel === "shop")
    await pause()
    await tap("close")
    await wait(p, () => !ec.panel)
    await p.evaluate(() => {
        const { x, y } = s.formation.recruit
        h.teleportTo(x, y)
        s.view = undefined
    })
    await action("Conversar")
    await wait(p, () => ec.panel === "recruit")
    await pause()
    await p.keyboard.press("Escape")
    await wait(p, () => !ec.panel)
    await click(p, /Antessala/i)
    await action("Enfrentar")
    await tap("Enfrentar")
    await wait(p, () => s.expedition.flow.phase === "battle")
    await p.evaluate(() => {
        const k = s.expedition.king
        k.takeDamage(k.health + k.shield + 1, h, "true")
    })
    await wait(p, () => s.expedition.flow.phase === "won")
    await p.evaluate(() => {
        const c = s.expedition.center
        h.teleportTo(c.x, c.y - 180)
        s.view = undefined
    })
    await action("Descer")
    await tap("Descer")
    await wait(p, () => s.floor === 2 && s.combatClock.nowMs > 0)
    await send("touchStart", { id: 1, x: 90, y: 280 }, { id: 2, x: 630, y: 260 })
    await send("touchMove", { id: 1, x: 130, y: 280 }, { id: 2, x: 580, y: 260 })
    await pause()
    await p.setViewportSize({ width: 390, height: 568 })
    await wait(p, () => s.scale.width === 390 && !s.controls.touch.vector("move") && !s.controls.touch.vector("aim"))
    await send("touchCancel")
    await shot(p, "rotation")
})
