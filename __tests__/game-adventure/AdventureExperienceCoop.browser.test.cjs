const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, wait, shot } = require("./economyBrowser.cjs")

test("grupo: crédito integral, caído e reconexão durante evolução", async (t) => {
    const [a, b] = await party(t, "xp-coop", true, "Maximus")
    const first = await a.evaluate(() => {
        const p = s.formation
        const [enemy] = s.economy.sources.keys()
        enemy.takeDamage(enemy.maxHealth * 100, h, "true")
        p.flushExperience()
        return ec.formation.total
    })
    assert.ok(first > 0)
    await wait(b, (n) => ec.formation.total === n, first)
    const state = await a.evaluate(() => {
        const p = s.formation,
            guest = s.party[1].unit
        p.join("grok", "host", undefined, undefined, 1)
        const enemies = [...s.economy.sources.keys()]
        guest.takeDamage(guest.maxHealth * 100, enemies[1], "true")
        enemies[1].takeDamage(enemies[1].maxHealth * 100, p.npc.get(1).unit, "true")
        p.flushExperience()
        return [guest.active, ec.formation.total, ec.formation.members[0].total]
    })
    assert.equal(state[0], false)
    assert.ok(state[2] > 0)
    assert.equal(state[1] - first, state[2])
    await wait(b, (n) => ec.formation.total === n, state[1])
    await b.evaluate(() => s.session.net.links.get("host").channels.get("state").close())
    await wait(a, () => !s.session.lobby.members[1].online)
    const expected = await a.evaluate(() => {
        for (const u of s.economy.sources.keys()) if (u.active) u.takeDamage(u.maxHealth * 100, h, "true")
        s.formation.flushExperience()
        const m = ec.formation.members[0]
        return [h.level, ec.formation.total, ec.formation.xp, m.level, m.xp, m.total, s.formation.npc.get(1).unit.level]
    })
    assert.ok(expected[0] > 1)
    await wait(b, (n) => !s.session.deadline && ec.formation.total === n, expected[1])
    const actual = await b.evaluate(() => {
        const m = ec.formation.members[0]
        return [h.level, ec.formation.total, ec.formation.xp, m.level, m.xp, m.total, s.formation.npc.get(1).unit.level]
    })
    t.diagnostic(JSON.stringify({ first, state, expected, actual }))
    assert.deepEqual(actual, expected)
    assert.equal(await b.evaluate(() => h.active), false)
    await shot(b, "xp-reconexao")
})
