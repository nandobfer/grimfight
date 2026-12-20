const { test } = require('node:test')
const assert = require('node:assert/strict')
const { party, wait } = require('./economyBrowser.cjs')
process.env.PARTY_PREVIEW = '1'

test('prévia compartilhada: carteiras e recrutador sobrevivem à descida com o mesmo controle', async t => {
    const pages = await party(t, 'shared', true)
    const [host] = pages
    const before = await host.evaluate(() => {
        const a = s.economy.authority
        const wallets = s.party.map((p, index) => {
            const w = a.players.get(p.encounter.playerId)
            a.prepare(w)
            w.gold = index + 1
            return { seat: p.seat, pilot: p.pilot, gold: w.gold, items: w.equipped }
        })
        s.formation.join('grok', s.party[1].encounter.playerId, undefined, undefined, 1)
        s.expedition.descend(2)
        return wallets
    })
    assert.deepEqual(before.map(p => p.pilot), ['laherce', 'laherce'])
    assert.deepEqual(before.map(p => p.seat), ['maximus', 'laherce'])
    assert.notDeepEqual(before[0].items, before[1].items)
    await Promise.all(pages.map(page => wait(page, () => s.floor === 2 && !s.loading && s.combatClock.nowMs > 0)))
    for (const [i, page] of pages.entries()) {
        const wallet = await page.evaluate(() => ({ gold: ec.wallet.gold, items: ec.wallet.equipped }))
        assert.deepEqual(wallet, { gold: before[i].gold, items: before[i].items })
    }
    assert.equal(await host.evaluate(() => s.formation.npc.get(1).owner === s.party[1].encounter.playerId), true)
    assert.equal(await host.evaluate(() => s.roster.saved.members[0].owner), 'laherce')
})
