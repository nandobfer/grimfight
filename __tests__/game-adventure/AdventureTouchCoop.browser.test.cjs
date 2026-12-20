const test = require("node:test")
const assert = require("node:assert/strict")
const { party, wait, click } = require("./economyBrowser.cjs")
process.env.EXPEDITION_PREVIEW = "1"
const controls = require("./touchControls.cjs")

test("guest release cannot retarget the other pile", async (t) => {
    const [a, b] = await party(t, "touch-dispute", true)
    for (const p of [a, b]) await p.setViewportSize({ width: 844, height: 390 })
    const guest = await controls(b),
        host = await controls(a)
    await a.evaluate(() => {
        const u = s.party[1].unit
        for (const amount of [6, 8]) s.economy.authority.put({ kind: "gold", amount }, { x: u.x, y: u.y + (amount === 6 ? 0 : 48) })
        s.economy.changed()
    })
    await wait(b, () => s.geometry.interaction.near?.drop?.amount === 6)
    const button = await guest.point()
    await guest.send("touchStart", button)
    await guest.pause()
    await a.keyboard.press("e")
    await wait(b, () => s.geometry.interaction.near?.drop?.amount === 8)
    await guest.pause()
    await guest.send("touchEnd", button)
    await b.waitForTimeout(450)
    for (const p of [a, b]) assert.deepEqual(await p.evaluate(() => ec.market.ground.map((d) => d.amount)), [8])
    const move = { id: 1, x: 130, y: 280 }
    const second = await guest.point()
    await guest.send("touchStart", move)
    await guest.send('touchStart',second)
    // Walk toward the second pile so it stays in range during a slow video frame.
    move.y += 35
    await guest.send("touchMove", move)
    await guest.send('touchEnd',second)
    assert.ok(await b.evaluate(() => s.controls.touch.vector("move")?.y > 0))
    await guest.send("touchEnd", move)
    await wait(a, () => !ec.market.ground.length)
    await click(a, /Queda/i)
    await wait(b, () => s.geometry.interaction.near?.verb === "Reanimar")
    await guest.pause()
    await guest.tap()
    await wait(b, () => s.expedition.view.progress !== undefined)
    await guest.pause()
    assert.ok(await b.evaluate(() => s.expedition.view.progress !== undefined && !s.adventureHud.zones.some(z => z.name === "interact")))
    assert.ok(await a.evaluate(() => s.expedition.channels.size === 1 && !s.geometry.interaction.elements.some(i => i.verb === "Reanimar" && i.available())))
    await guest.send("touchStart", move)
    await guest.send("touchMove", { ...move, y: move.y - 35 })
    await wait(a, () => !s.expedition.channels.size && !h.active)
    await guest.send("touchEnd", move)
    await wait(b, () => s.expedition.view.progress === undefined && s.geometry.interaction.near?.verb === "Reanimar")
    await guest.tap()
    await wait(a, () => h.active && h.health > 0)
    await click(a, /Antessala/i)
    await wait(a, () => s.geometry.interaction.near?.verb === "Enfrentar")
    await host.tap()
    await host.tap("Estou pronto")
    await guest.tap("Estou pronto")
    await wait(a, () => s.expedition.flow.phase === "battle")
    await a.evaluate(() => {
        const k = s.expedition.king
        k.takeDamage(k.health + k.shield + 1, h, "true")
    })
    await wait(a, () => s.expedition.flow.phase === "won")
    await a.evaluate(() => {
        const c = s.expedition.center
        h.teleportTo(c.x, c.y - 180)
        s.view = undefined
    })
    await wait(a, () => s.geometry.interaction.near?.verb === "Descer")
    await host.tap()
    await host.tap("Estou pronto")
    await guest.tap("Estou pronto")
    for (const p of [a, b]) await wait(p, () => s.floor === 2 && !s.loading)
})
