const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, wait, go, shot } = require("./economyBrowser.cjs")
const { aim } = require("./economyRoute.cjs")
const { zone, message } = require("./inventoryCanvas.cjs")

test("arraste por toque, bordas, prévia, compra e descarte", async (t) => {
    const [p] = await party(t, "touch")
    const cdp = await p.context().newCDPSession(p)
    const touch = (type, point) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: point ? [point] : [] })
    const slot = (i) => zone(p, `bag:${i}`)
    const center = async (loc) => {
        const r = await loc.boundingBox()
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
    }
    async function start(loc) {
        await loc.scrollIntoViewIfNeeded()
        await touch("touchStart", await center(loc))
    }
    async function move(loc) {
        await loc.scrollIntoViewIfNeeded()
        await touch("touchMove", await center(loc))
        await wait(p, () => s.inventoryHud.dragging)
    }
    await go(p, "shop")
    await p.evaluate(() => {
        const w = s.economy.authority.players.get("local")
        w.gold = 100
        w.inventory = Array.from({ length: 20 }, (_, i) => ({ key: i === 0 ? "deathblade" : "rod", id: "test" + i }))
        s.economy.changed()
    })
    await p.keyboard.press("i")
    await wait(p, () => ec.panel === "bag")
    for (const [width, height] of [
        [390, 844],
        [844, 390],
        [1366, 768],
    ]) {
        await p.setViewportSize({ width, height })
        await wait(p, (w) => s.inventoryHud.width === w, width)
        const ids = await p.evaluate(() => ec.wallet.inventory.map((i) => i.id))
        ;[ids[0], ids[19]] = [ids[19], ids[0]]
        await start(slot(0))
        if (height === 390) {
            const panel = zone(p, "grid")
            const rect = await panel.boundingBox()
            await touch("touchMove", { x: rect.x + rect.width / 2, y: rect.y + rect.height - 8 })
            await wait(p, () => {
                const l = s.inventoryHud.layout
                return l.max > 0 && l.first === l.max
            })
        }
        await touch("touchMove", await center(slot(19)))
        await touch("touchEnd")
        await wait(p, (id) => ec.wallet.inventory[19].id === id, ids[19])
        assert.deepEqual(await p.evaluate(() => ec.wallet.inventory.map((i) => i.id)), ids)
    }
    await p.setViewportSize({ width: 390, height: 844 })
    await start(slot(1))
    await move(slot(2))
    await message(p, "Archmage")
    assert.match(await p.evaluate(() => s.inventoryHud.hint), /Archmage/i)
    const uncovered = () =>
        p.evaluate(() => {
            const title = s.inventoryHud.tip.texts[0],
                canvas = s.game.canvas.getBoundingClientRect()
            return (
                title.visible &&
                canvas.top + ((title.y - title.displayHeight / 2) * canvas.height) / s.scale.height >=
                    canvas.top + (s.adventureHud.layout.hero.y+s.adventureHud.layout.hero.height)*canvas.height/s.scale.height
            )
        })
    assert.ok(await uncovered())
    await shot(p, "touch-preview")
    await move(slot(19))
    await wait(p, () => !s.inventoryHud.hint.includes("Archmage"))
    await move(slot(2))
    await touch("touchCancel")
    await wait(p, () => !s.inventoryHud.hint)
    assert.equal(await p.evaluate(() => ec.wallet.inventory.length), 20)
    const seq = await p.evaluate(() => ec.seq)
    await start(slot(1))
    await move(slot(2))
    await move(slot(1))
    await touch("touchEnd")
    await start(slot(1))
    await move(zone(p, "stats"))
    await touch("touchEnd")
    assert.equal(await p.evaluate(() => ec.seq), seq)
    await start(slot(19))
    await touch("touchMove", { x: 195, y: 808 })
    await message(p, "Soltar no chão")
    await touch("touchEnd")
    await wait(p, () => ec.market.ground.some((d) => d.item?.id === "test0"))
    await p.keyboard.press("Escape")
    await p.setViewportSize({ width: 1366, height: 768 })
    await aim(p, "shop")
    await p.keyboard.press("e")
    await wait(p, () => ec.panel === "shop")
    await p.setViewportSize({ width: 390, height: 844 })
    await wait(p, () => s.inventoryHud.width === 390)
    const offer = zone(p, "offer:0")
    await offer.tap()
    await zone(p, "Comprar").waitFor()
    await p.setViewportSize({ width: 390, height: 568 })
    await wait(p, () => s.inventoryHud.height === 568)
    await offer.tap()
    await zone(p, "Comprar").waitFor()
    await shot(p, "short-shop")
    await start(offer)
    // Ambas as áreas permanecem visíveis em retrato.
    assert.ok((await offer.boundingBox()).y < (await slot(0).boundingBox()).y)
    await touch("touchMove", await center(slot(0)))
    await wait(p, () => !!s.inventoryHud.hint)
    await touch("touchEnd")
    await zone(p, "Combinar").waitFor()
    await wait(p, () => ec.wallet.inventory.length === 20 && ec.market.offers[0].sold)
    const purchased = await p.evaluate(() => ec.wallet.inventory.at(-1).id)
    await zone(p, "Combinar").tap()
    await wait(p, () => ec.wallet.inventory.length === 19 && ec.wallet.inventory[0].key !== "rod")
    assert.equal(await p.evaluate((id) => ec.wallet.inventory.some((i) => i.id === id), purchased), false)
    const balance = await p.evaluate(() => ec.wallet.gold)
    await start(slot(0))
    await move(offer)
    assert.ok(await uncovered())
    await shot(p, "touch-sale")
    await touch("touchEnd")
    await wait(p, (g) => ec.wallet.gold > g && ec.wallet.inventory.length === 18, balance)
    await p.evaluate(() => {
        const w = s.economy.authority.players.get("local")
        w.inventory = [{ id: "gloves", key: "thiefsgloves" }]
        w.equipped = [{ id: "blade", key: "deathblade" }]
        s.economy.changed()
    })
    await wait(p, () => ec.wallet.equipped[0]?.id === "blade")
    const before = await p.evaluate(() => ec.wallet)
    await start(slot(0))
    await move(zone(p, "gear:1"))
    await message(p, "exigem todos os espaços")
    await shot(p, "gloves-refused")
    await touch("touchEnd")
    assert.deepEqual(await p.evaluate(() => ec.wallet), before)
})
