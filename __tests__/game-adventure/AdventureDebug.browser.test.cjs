const test = require("node:test")
const assert = require("node:assert/strict")
const { party, click, wait, shot } = require("./economyBrowser.cjs")

test("criação repetida, atalhos, capacidade e fechamento", async (t) => {
    const [p] = await party(t, "debug", false, "Laherce")
    const before = await p.evaluate(() => [ec.wallet.gold, ec.market])
    await p.keyboard.down("d")
    await click(p, "Open debug menu")
    await p.keyboard.up("d")
    const input = p.getByRole("combobox")
    await input.pressSequentially("wasdier")
    assert.equal(await p.evaluate(() => ec.panel), "debug")
    let count = 0
    const spawn = async () => {
        await click(p, "spawn")
        await wait(p, (n) => ec.wallet.inventory.length === n, ++count)
    }
    for (const name of ["Kraken Slayer", "Cajado do Arcanjo", "Titan's Resolve", "Guinsoo"]) {
        await input.fill(name)
        await p.getByRole("option").first().click()
        await spawn()
    }
    await spawn()
    await shot(p, "repetido")
    const capacity = await p.evaluate(
        async () => (await import("/src/game/systems/Adventure/Economy/AdventureEconomyBalance.ts")).economy.capacity,
    )
    while (count < capacity) await spawn()
    await click(p, "spawn")
    await p.getByText("Mochila cheia.", { exact: true }).first().waitFor()
    await shot(p, "cheia")
    assert.deepEqual(await p.evaluate(() => [ec.wallet.gold, ec.market]), before)
    assert.equal(await p.evaluate(() => new Set(ec.wallet.inventory.map((i) => i.id)).size), capacity)
    await p.keyboard.press("Escape")
    await wait(p, () => !ec.panel)
    await p.keyboard.press("i")
    await wait(p, () => ec.panel === "bag")
    await shot(p, "mochila")
    await p.keyboard.press("Escape")
    await click(p, "Open debug menu")
    await input.waitFor()
    await p.mouse.click(20, 400)
    await wait(p, () => !ec.panel && !h.target && !h.moving)
})
