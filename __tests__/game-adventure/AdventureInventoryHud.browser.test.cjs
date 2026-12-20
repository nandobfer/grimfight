const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, wait, shot, go } = require("./economyBrowser.cjs")
const { zone } = require("./inventoryCanvas.cjs")
const { aim } = require("./economyRoute.cjs")

test("contadores, baú, zoom, cancelamento e reinício da cena", async (t) => {
    const [p] = await party(t, "hud")
    const counters = () =>
        p.evaluate(() => {
            const nodes = document.querySelectorAll(".game-counters > div")
            return [...nodes].map((n) => n.textContent.trim())
        })
    const initial = await counters()
    assert.deepEqual(
        initial,
        await p.evaluate(() => [String(s.floor), `${Math.ceil(h.health)}/${Math.ceil(h.maxHealth)}`, String(ec.wallet.gold)]),
    )
    assert.equal(await p.locator("#gold-coin-counter").count(), 1)
    await p.evaluate(() => {
        window.oldHud = s.inventoryHud
        h.health = h.maxHealth / 2
        const w = s.economy.authority.players.get("local")
        w.gold = 99
        w.inventory.push({ key: "rod", id: "i901" }, { key: "rod", id: "i902" })
        s.economy.changed()
    })
    await wait(p, () => document.querySelector("#gold-coin-counter").textContent === "99")
    assert.notEqual((await counters())[1], initial[1])
    await zone(p, "chest").click()
    await wait(p, () => ec.panel === "bag")
    const before = await zone(p, "bag:0").boundingBox()
    await p.evaluate(() => s.cameras.main.setZoom(1.5))
    await shot(p, "zoom")
    assert.deepEqual(await zone(p, "bag:0").boundingBox(), before)
    const gesture = async () => {
        await zone(p, "bag:0").hover()
        await p.mouse.down()
        await zone(p, "bag:1").hover()
        await wait(p, () => s.inventoryHud.dragging && s.inventoryHud.hint.includes("Rabadon"))
    }
    await gesture()
    await p.evaluate(() => {
        const c = s.game.canvas
        c.releasePointerCapture(s.inventoryHud.press.id)
    })
    await p.mouse.move(620, 320)
    await p.mouse.up()
    await wait(p, () => !s.inventoryHud.dragging)
    assert.equal(await p.evaluate(() => ec.wallet.inventory.length), 2)
    await gesture()
    await p.keyboard.press("Escape")
    await p.mouse.up()
    await wait(p, () => !ec.panel && !s.inventoryHud.opened && !s.inventoryHud.hint)
    assert.equal(await p.evaluate(() => ec.wallet.inventory.length), 2)
    await go(p, "shop")
    await aim(p, "shop")
    await p.keyboard.press("e")
    await wait(p, () => ec.panel === "shop")
    for (const [width, height] of [
        [1920, 1080],
        [844, 390],
        [390, 844],
        [1280, 720],
    ]) {
        await p.setViewportSize({ width, height })
        await wait(p, (width) => s.inventoryHud.width === width, width)
        await zone(p, "offer:0").click()
        await zone(p, "Comprar").waitFor()
        await shot(p, `shop-${width}`)
    }
    await p.keyboard.press("Escape")
    await wait(p, () => !ec.panel)
    await p.keyboard.press("Escape")
    await p.getByRole("button", { name: "Reiniciar encontro" }).click()
    await wait(p, () => s.inventoryHud && oldHud !== s.inventoryHud && !s.loading && oldHud.abort.signal.aborted)
    await wait(p, () => document.querySelector("#gold-coin-counter")?.textContent === String(ec.wallet.gold))
    assert.deepEqual(await counters(), initial)
    assert.equal(await p.evaluate(() => oldHud.root.scene == null), true)
})
