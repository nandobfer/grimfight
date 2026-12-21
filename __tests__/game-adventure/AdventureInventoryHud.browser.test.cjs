const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, wait, shot, go } = require("./economyBrowser.cjs")
const { zone } = require("./inventoryCanvas.cjs")
const { aim } = require("./economyRoute.cjs")

test("contadores, baú, zoom, cancelamento e reinício da cena", async (t) => {
    const [p] = await party(t, "hud")
    const counters = () =>
        p.evaluate(() => {
            return s.adventureHud.panel.texts.slice(0,3).map(t=>t.text)
        })
    const initial = await counters()
    assert.deepEqual(
        initial,
        await p.evaluate(() => [String(s.floor), "1", String(ec.wallet.gold)]),
    )
    assert.equal(await p.evaluate(()=>s.adventureHud.panel.coins.filter(c=>c.visible&&c.anims.isPlaying).length), 1)
    await p.evaluate(() => {
        window.oldHud = s.inventoryHud
        h.health = h.maxHealth / 2
        const w = s.economy.authority.players.get("local")
        w.gold = 99
        w.inventory.push({ key: "rod", id: "i901" }, { key: "rod", id: "i902" })
        s.economy.changed()
    })
    // The wallet publishes synchronously; health follows on the next scene update.
    await wait(p, () => s.adventureHud.panel.texts[2].text === "99" &&
        s.adventureHud.panel.texts.some(t => t.visible && t.text === `${Math.ceil(h.health)}/${Math.ceil(h.maxHealth)} (50%)`))
    assert.equal((await counters())[1], "1")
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
        await wait(p, () => s.inventoryHud.dragging && s.inventoryHud.hint.includes("Archmage"))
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
    await p.evaluate(async () => {
        const { EventBus } = await import('/src/game/tools/EventBus.ts')
        EventBus.once('game-ready', scene => {
            window.firstFrame = scene.adventureHud.panel.texts.slice(0, 3).map(t => t.text)
        })
    })
    await zone(p,'Reiniciar encontro').click()
    await zone(p,'Confirmar').click()
    await wait(p, () => s.inventoryHud && oldHud !== s.inventoryHud && !s.loading && oldHud.abort.signal.aborted)
    await wait(p, () => s.adventureHud.panel.texts[2].text === String(ec.wallet.gold))
    assert.deepEqual(await counters(), initial)
    assert.deepEqual(await p.evaluate(() => window.firstFrame), initial)
    assert.equal(await p.evaluate(() => oldHud.root.scene == null), true)
})
