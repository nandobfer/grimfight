const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, wait, go, shot } = require("./economyBrowser.cjs")
const { aim } = require("./economyRoute.cjs")

test("arraste por toque, bordas, prévia, compra e descarte", async (t) => {
    const [p] = await party(t, "touch")
    const cdp = await p.context().newCDPSession(p)
    const touch = (type, point) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: point ? [point] : [] })
    const slot = (i) => p.locator(`[data-slot="bag:${i}"]`)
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
        await p.locator("body > [data-drag-overlay]").waitFor()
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
        const ids = await p.evaluate(() => ec.wallet.inventory.map((i) => i.id))
        ;[ids[0], ids[19]] = [ids[19], ids[0]]
        await start(slot(0))
        if (height === 390) {
            const panel = p.locator("[role=dialog] > [data-scroll]")
            const rect = await panel.boundingBox()
            await touch("touchMove", { x: rect.x + rect.width / 2, y: rect.y + rect.height - 8 })
            await wait(p, () => {
                const el = document.querySelector("[role=dialog] > [data-scroll]")
                return el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 1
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
    const tooltip = p.locator(".MuiPopper-root")
    await tooltip.waitFor()
    assert.match(await tooltip.innerText(), /Rabadon/i)
    await shot(p, "touch-preview")
    await move(slot(19))
    await tooltip.waitFor({ state: "hidden" })
    await move(slot(2))
    await touch("touchCancel")
    await tooltip.waitFor({ state: "hidden" })
    assert.equal(await p.evaluate(() => ec.wallet.inventory.length), 20)
    const seq = await p.evaluate(() => ec.seq)
    await start(slot(1))
    await move(slot(2))
    await move(slot(1))
    await touch("touchEnd")
    await start(slot(1))
    await move(p.locator("summary").first())
    await touch("touchEnd")
    assert.equal(await p.evaluate(() => ec.seq), seq)
    await start(slot(19))
    await touch("touchMove", { x: 195, y: 808 })
    await p.getByText("Soltar no chão").waitFor()
    await touch("touchEnd")
    await wait(p, () => ec.market.ground.some((d) => d.item?.id === "test0"))
    await p.keyboard.press("Escape")
    await p.setViewportSize({ width: 1366, height: 768 })
    await aim(p, "shop")
    await p.keyboard.press("e")
    await wait(p, () => ec.panel === "shop")
    await p.setViewportSize({ width: 390, height: 844 })
    const offer = p.locator("[data-offer]").first()
    await offer.tap()
    await p.getByRole("button", { name: /Comprar/ }).waitFor()
    await start(offer)
    const panel = await p.getByRole("dialog").boundingBox()
    await touch("touchMove", { x: 195, y: panel.y + panel.height - 8 })
    await wait(p, () => {
        const el = document.querySelector("[role=dialog]")
        return el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 1
    })
    await touch("touchMove", await center(slot(0)))
    await tooltip.waitFor()
    await touch("touchEnd")
    await p.getByRole("button", { name: "Combinar", exact: true }).waitFor()
    await wait(p, () => ec.wallet.inventory.length === 20 && ec.market.offers[0].sold)
    const purchased = await p.evaluate(() => ec.wallet.inventory.at(-1).id)
    await p.getByRole("button", { name: "Combinar", exact: true }).tap()
    await wait(p, () => ec.wallet.inventory.length === 19 && ec.wallet.inventory[0].key !== "rod")
    assert.equal(await p.evaluate((id) => ec.wallet.inventory.some((i) => i.id === id), purchased), false)
    const balance = await p.evaluate(() => ec.wallet.gold)
    await start(slot(0))
    await move(offer)
    await shot(p, "touch-sale")
    await touch("touchEnd")
    await wait(p, (g) => ec.wallet.gold > g && ec.wallet.inventory.length === 18, balance)
})
