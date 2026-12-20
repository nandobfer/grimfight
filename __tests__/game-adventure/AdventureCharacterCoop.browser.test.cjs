const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, wait, shot } = require("./economyBrowser.cjs")
const { zone } = require("./inventoryCanvas.cjs")
process.env.PARTY_PREVIEW = "1"
test("WebRTC: convidado inspeciona NPC sem abrir mochila e acompanha o anfitrião", async (t) => {
    const [a, b] = await party(t, "character-coop", true)
    await a.evaluate(() => {
        s.formation.configure("+grok")
        s.economy.authority.players.get(s.party[0].encounter.playerId).inventory.push({ id: "i900", key: "sword" })
        s.economy.changed()
    })
    await wait(b, () => s.formation.view.rows.some((a) => a.id === "npc:1"))
    await b.keyboard.press("c")
    await zone(b, "ally:npc:1").click()
    const damage = () => a.evaluate(() => s.formation.npc.get(1).unit.attackDamage)
    const before = await damage()
    await a.keyboard.press("i")
    await zone(a, "ally:npc:1").click()
    await zone(a, "bag:0").dragTo(zone(a, "gear:0"))
    await wait(a, (n) => s.formation.npc.get(1).unit.attackDamage > n, before)
    await wait(
        b,
        (n) =>
            ec.companions["npc:1"].stats.attackDamage === n &&
            s.adventureHud.panel.texts.some((t) => t.visible && t.text === String(+n.toFixed(2))),
        await damage(),
    )
    await zone(b, "item:i900").waitFor()
    await shot(b, "equipped")
    const speed = await b.evaluate(() => ec.companions["npc:1"].details.speed)
    await a.evaluate(() => {
        const u = s.formation.npc.get(1).unit
        u.health /= 2
    })
    await wait(b, (n) => ec.companions["npc:1"].details.speed > n, speed)
    assert.equal(await b.evaluate(() => ec.panel), "")
    await a.keyboard.press("Escape")
    await b.keyboard.press("Escape")
    const npc = await a.evaluate(() => {
        const u = s.formation.npc.get(1).unit
        return `${Math.ceil(u.health)}/${Math.ceil(u.maxHealth)} (`
    })
    for (const page of [a, b]) {
        await wait(page, prefix => s.adventureHud.panel.texts.some(t => t.visible && t.text.startsWith(prefix)), npc)
        assert.ok((await zone(page, "party:npc:1").innerText()).includes(npc))
        assert.equal(await zone(page, "lives").innerText(), "1")
        const remote = await page.evaluate(() => s.party.find(p => p.unit !== h).unit.id)
        assert.match(await zone(page, "party:" + remote).innerText(), /\d+\/\d+ \(100%\).*\d+\/\d+ \(\d+%\)/)
    }
    await b.keyboard.press("c")
    await zone(b, "ally:npc:1").click()
    await a.evaluate(() => s.formation.configure("clear"))
    await wait(b, () => s.adventureHud.panel.selected === h.id)
    await b.keyboard.press("Escape")
    await b.keyboard.press("Escape")
    await zone(b, "Continuar").waitFor()
    const clock = await a.evaluate(() => s.combatClock.nowMs)
    await wait(a, (n) => s.combatClock.nowMs > n, clock)
    await zone(b, "Continuar").click()
    for (const p of [a, b]) await p.keyboard.press("m")
    await a.evaluate(() => s.formation.configure("corridor"))
    await wait(a, () => s.geometry.interaction.near?.label === "Abrir porta")
    await a.keyboard.press("m")
    await a.keyboard.press("e")
    await wait(b, () => s.geometry.doors.some((d) => d.open))
    await shot(b, "map-guest")
    await b.keyboard.press("Tab")
    await wait(b, () => s.adventureHud.layer === "world")
})
