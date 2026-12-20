const {zone}=require('./inventoryCanvas.cjs')
const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, wait, shot, go, click } = require("./economyBrowser.cjs")
const { aim } = require("./economyRoute.cjs")
process.env.PARTY_PREVIEW = "1"
for (const battle of [false, true]) {
    const layout = battle ? 'chefe com inspetor lateral' : 'mochila empilhada'
    test(`${layout}: toque cura o anfitrião fora da câmera pelo retrato`, t => healDistantHost(t, battle))
}
async function healDistantHost(t, battle) {
    if (battle) {
        const previous = process.env.EXPEDITION_PREVIEW
        t.after(() => {
            if (previous === undefined) delete process.env.EXPEDITION_PREVIEW
            else process.env.EXPEDITION_PREVIEW = previous
        })
        process.env.EXPEDITION_PREVIEW = '1'
    }
    const [a, b] = await party(t, battle ? 'touch-boss-distant' : 'touch-distant', true)
    if (battle) {
        await click(a, /Antessala/i)
        await wait(a, () => s.geometry.interaction.near?.bounds.gate)
        await a.keyboard.press('e')
        for (const p of [a, b]) await click(p, /Estou pronto/i)
        await wait(b, () => s.expedition.view.phase === 'battle')
    }
    await b.setViewportSize(battle ? { width: 524, height: 320 } : { width: 390, height: 568 })
    const host = await a.evaluate(() => {
        for (const enemy of s.enemyTeam.getChildren()) enemy.frozen = true
        const wallet = s.economy.authority.players.get(s.party[1].encounter.playerId)
        wallet.inventory.push({ key: "healthpotion", id: "p1" })
        const far = [...s.economy.world.objects.values()].find(o => Math.abs(o.x - h.x) > 900)
        h.teleportTo(far.x, far.y - 50)
        h.health = h.maxHealth / 2
        s.economy.changed()
        return h.id
    })
    await wait(b, () => {
        const u = s.party[0].unit
        return u.health < u.maxHealth && !s.camera.worldView.contains(u.x, u.y) && ec.wallet.inventory.length === 1
    })
    await zone(b, 'chest').tap()
    await wait(b, battle => battle ? s.inventoryHud.layout?.side : s.inventoryHud.layout?.stacked, battle)
    if (battle) await zone(b, 'bag:0').tap()
    const target = await zone(b, 'party:' + host).boundingBox()
    if (battle) {
        const info = await zone(b, 'info').boundingBox()
        assert.ok(target.y + target.height <= info.y, JSON.stringify({ target, info }))
        assert.ok(target.x + target.width <= (await zone(b, 'boss').boundingBox()).x)
        assert.equal(await b.evaluate(() => s.expedition.view.phase), 'battle')
    }
    const source = await zone(b, 'bag:0').boundingBox()
    const cdp = await b.context().newCDPSession(b)
    const touch = (type, r) => cdp.send('Input.dispatchTouchEvent', {
        type, touchPoints: r ? [{ x: r.x + r.width / 2, y: r.y + r.height / 2 }] : [],
    })
    await touch('touchStart', source)
    await touch('touchMove', target)
    await wait(b, () => s.inventoryHud.hint.includes('Curar Maximus'))
    await touch('touchEnd')
    await wait(a, () => h.health > h.maxHealth / 2)
    await wait(b, () => !ec.wallet.inventory.length)
}
async function dispute(a, b, gesture, id) {
    await b.evaluate(() => {
        const send = s.session.send
        delete window.deliver
        s.session.send = function (kind, ...args) {
            if (kind !== "economy") return send.call(this, kind, ...args)
            this.send = send
            window.contested = args[0].action.id
            window.deliver = () => send.call(this, kind, ...args)
        }
    })
    await gesture(b)
    await wait(b, () => window.deliver)
    assert.equal(await b.evaluate(() => contested), id)
    await gesture(a)
    await b.evaluate(() => deliver())
}
test("convidado cura anfitrião e equipa NPC; duas disputas", async (t) => {
    const pages = await party(t, "potion-coop", true),
        [a, b] = pages
    await a.evaluate(() => {
        for (const e of s.enemyTeam.getChildren()) e.frozen = true
    })
    await go(a, "shop")
    const host = await a.evaluate(() => {
        s.formation.configure("+grok")
        const auth = s.economy.authority
        for (const w of auth.players.values()) w.gold = 100
        auth.players.get(s.party[1].encounter.playerId).inventory.push({ key: "sword", id: "i900" })
        h.health = h.maxHealth / 2
        s.economy.changed()
        return h.id
    })
    for (const p of pages) {
        await aim(p, "shop")
        await p.keyboard.press("e")
        await wait(p, () => ec.panel === "shop")
        await zone(p,'potion').click()
        await zone(p,'Comprar').click()
    }
    await Promise.all(pages.map((p) => wait(p, () => ec.market.offers.at(-1).remaining === 1)))
    await dispute(a, b, (p) => zone(p,'Comprar').click(), "potion")
    for (const p of pages) {
        await wait(p, () => ec.market.offers.at(-1).sold)
        await p.keyboard.press("Escape")
        await wait(p, () => !ec.panel)
        await p.keyboard.press("i")
        await wait(p, () => ec.panel === "bag")
        await zone(p,'ally:npc:1').click()
    }
    assert.equal(
        await a.evaluate(() =>
            [...s.economy.authority.players.values()].reduce((n, w) => n + w.inventory.filter((i) => i.key === "healthpotion").length, 0),
        ),
        3,
    )
    await zone(b,'bag:1').dragTo(zone(b,'party:'+host))
    await wait(a, () => h.health > h.maxHealth / 2)
    const base = await a.evaluate(() => s.formation.npc.get(1).unit.attackDamage)
    await zone(b,'bag:0').dragTo(zone(b,'gear:0'))
    for (const p of pages) await wait(p, (n) => ec.companions["npc:1"].stats.attackDamage > n, base)
    await shot(b, "convidado")
    const expected = await a.evaluate(() => {
        const auth = s.economy.authority
        return {
            wallets: s.party.map((p) => auth.players.get(p.encounter.playerId)),
            gear: s.formation.npc.get(1).gear.equipped,
            stock: auth.market.offers.find((o) => o.id === "potion"),
            hp: h.health,
        }
    })
    assert.deepEqual(expected.gear, [{ key: "sword", id: "i900" }])
    assert.equal(expected.stock.remaining, 0)
    t.diagnostic(JSON.stringify(expected))
    await b.evaluate(() => {
        window.previousEconomy = ec
        s.session.net.links.get("host").channels.get("state").close()
    })
    await wait(a, () => !s.session.lobby.members[1].online)
    await wait(b, () => !s.session.deadline && ec !== previousEconomy && ec.full && !ec.panel)
    for (const [index, p] of pages.entries()) {
        const actual = await p.evaluate(() => ({
            wallet: ec.wallet,
            gear: ec.companions["npc:1"].equipped,
            stock: ec.market.offers.find((o) => o.id === "potion"),
            hp: s.party[0].unit.health,
        }))
        assert.deepEqual(actual.wallet, expected.wallets[index])
        assert.deepEqual(actual.gear, expected.gear)
        assert.deepEqual(actual.stock, expected.stock)
        assert.equal(actual.hp, expected.hp)
        if (await p.evaluate(() => !ec.panel)) await p.keyboard.press("i")
        await zone(p,'ally:npc:1').click()
    }
    assert.equal(await a.evaluate(() => {
        const auth = s.economy.authority
        return [
            ...Array.from(auth.players.values()).flatMap(w => [...w.inventory, ...w.equipped]),
            ...Array.from(s.formation.npc.values()).flatMap(n => n.gear.equipped),
            ...auth.market.ground.map(d => d.item),
        ].filter(i => i?.id === "i900").length
    }), 1)
    const remove = (p) => zone(p,'gear:0').dragTo(zone(p,'bag:5'))
    await remove(a)
    await wait(a, () => ec.wallet.inventory.some((i) => i.id === "i900"))
    await zone(a,'sword').dragTo(zone(a,'gear:0'))
    for (const p of pages) await wait(p, () => ec.companions["npc:1"].equipped.length === 1)
    await dispute(a, b, remove, "i900")
    for (const p of pages) await wait(p, () => !ec.companions["npc:1"].equipped.length)
    assert.equal(
        await a.evaluate(() => [...s.economy.authority.players.values()].flatMap((w) => w.inventory).filter((i) => i.id === "i900").length),
        1,
    )
    await shot(a, "anfitriao")
    const wallets=await Promise.all(pages.map(p=>p.evaluate(()=>ec.wallet)))
    if(process.env.ADVENTURE_SHOTS) require('node:fs').writeFileSync(`${process.env.ADVENTURE_SHOTS}/disputas.json`,JSON.stringify({beforeReconnect:expected,afterDispute:wallets},null,2)+'\n')
})
