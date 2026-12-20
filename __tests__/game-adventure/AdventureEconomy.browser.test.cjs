const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, click, wait, shot, go } = require("./economyBrowser.cjs")
test("expedição, combinação, combate e comércio", async (t) => {
    const [p] = await party(t, "expedicao")
    const keys = await p.evaluate(() => [...s.economy.authority.chests.keys()])
    await go(p, keys[0])
    await shot(p, "fechado")
    await p.keyboard.press("e")
    await wait(p, () => ec.market.ground.length >= 2)
    await shot(p, "saqueado")
    for (let i = 0; i < 2; i++) {
        const id = await p.evaluate(() => ec.market.ground[0].id)
        await go(p, id)
        await p.keyboard.press("e")
        await wait(p, (n) => ec.wallet.inventory.length === n, i + 1)
    }
    await p.keyboard.press("i")
    await wait(p, () => ec.panel === "bag")
    const bag = p.getByRole("dialog").getByRole("button")
    await bag.nth(4).click()
    await shot(p, "comparacao")
    await bag.nth(4).dragTo(bag.nth(5))
    await click(p, "Combinar")
    await wait(p, () => ec.wallet.inventory.length === 1)
    await bag.nth(4).click()
    await shot(p, "fusao")
    await p.keyboard.press("Escape")
    await wait(p, () => !ec.panel)
    await p.evaluate(require("./positionFoes.cjs"))
    await p.evaluate(() => {
        const enemy = foes[0]
        enemy.teleportTo(h.x + 55, h.y)
        // Control the hit timing and variance, keeping the real impact and mitigation paths.
        enemy.attackLocked = enemy.moveLocked = h.manaLocked = true
        enemy.minDamageMultiplier = enemy.maxDamageMultiplier = 1
        enemy.critChance = -1
    })
    const hit = async () => {
        await wait(p, () => !ec.panel && foes[0].visible && !h.shield)
        const result = await p.evaluate(() => {
            const enemy = foes[0], hp = h.health, entries = new Set(s.children.list.filter(o => o.visible && o.front))
            if (s.state !== "fighting" || !h.active || !enemy.active) throw Error("Combate inativo")
            enemy.onAttackLand("normal", h, h.maxHealth / 8)
            const number = s.children.list.find(o => o.visible && o.front && !entries.has(o) && Math.abs(o.x - h.x) <= 2 && o.y < h.y)
            return { loss: hp - h.health, shown: Number(number?.front.text) }
        })
        assert.ok(result.loss > 0)
        assert.equal(result.shown, Math.round(result.loss))
        t.diagnostic(JSON.stringify(result))
        await p.waitForTimeout(850)
        return result
    }
    const change = async (equip) => {
        await p.keyboard.press("i")
        await wait(p, () => ec.panel === "bag")
        await bag.nth(equip ? 4 : 1).click()
        await click(p, equip ? "Equipar" : "Remover")
        await wait(p, (n) => ec.wallet.equipped.length === n, Number(equip))
        if (equip) await shot(p, "ficha")
        await p.keyboard.press("Escape")
        await wait(p, () => !ec.panel)
    }
    const before = await p.evaluate(() => ec.stats)
    const baseline = await hit()
    await change(true)
    assert.notDeepEqual(await p.evaluate(() => ec.stats), before)
    const armored = await hit()
    assert.ok(armored.loss < baseline.loss && armored.shown < baseline.shown)
    await change(false)
    const removed = await hit()
    assert.equal(removed.shown, baseline.shown)
    assert.ok(Math.abs(removed.loss - baseline.loss) < 1e-6)
    await change(true)
    const gold = await p.evaluate(() => {
        h.manaLocked = false
        foes[0].attackLocked = foes[0].moveLocked = false
        foes[0].health = 1
        return ec.wallet.gold
    })
    await p.mouse.move(850, 384)
    await wait(p, (g) => ec.wallet.gold > g, gold)
    await go(p, keys[2])
    await p.keyboard.press("e")
    await wait(p, () => ec.market.opened.length === 2)
    await go(p, "shop")
    await shot(p, "comerciante")
    await p.keyboard.press("e")
    await wait(p, () => ec.panel === "shop")
    await bag.nth(0).click()
    await shot(p, "loja")
    await click(p, /Comprar/)
    await wait(p, () => ec.market.offers[0].sold)
    await bag.nth(8).click()
    await click(p, /Comprar/)
    await p.getByText("Ouro insuficiente.").waitFor()
    await shot(p, "saldo")
    await bag.nth(10).click()
    await click(p, /Vender/)
    await click(p, /Confirmar venda/)
    await wait(p, () => !ec.wallet.equipped.length)
    await p.evaluate(() => {
        const a = s.economy.authority,
            w = a.players.get("local")
        while (w.inventory.length < 20) w.inventory.push({ key: "vest", id: "fixture" + w.inventory.length })
        w.gold = 100
        s.economy.broadcast()
    })
    await bag.nth(1).click()
    await click(p, /Comprar/)
    await p.getByText("Mochila cheia.").waitFor()
    await shot(p, "cheia")
    await p.keyboard.press("Escape")
    await p.setViewportSize({ width: 760, height: 400 })
    await p.keyboard.press("i")
    await bag.nth(23).click()
    await click(p, "Soltar")
    await wait(p, () => ec.wallet.inventory.length === 19)
    await p.keyboard.press("Escape")
    await wait(p, () => !ec.panel && !h.target)
})
