const test = require('node:test')
const assert = require('node:assert/strict')
const { party, wait, shot } = require('./economyBrowser.cjs')
const { contest, aim } = require('./economyRoute.cjs')
const { zone } = require('./inventoryCanvas.cjs')

process.env.DUNGEON_SIZE = 'Pequena'
process.env.DUNGEON_SEED = '42'

// Isolate economy and resynchronisation. The uninterrupted journeys use no setup.
for (const label of process.env.A14 ? ['Covil do Dragão'] : ['Templo Celestial','Vazio Abissal']) test(label, async t => {
    process.env.DUNGEON_THEME = label
    const [host,guest] = await party(t,label,true,'Dracula','Frank')
    const layout = () => ({cells:Array.from(s.layout.cells),doors:s.layout.doors,theme:s.settings.theme,
        enemies:s.enemyTeam.getChildren().map(u=>u.name)})
    assert.deepEqual(await host.evaluate(layout),await guest.evaluate(layout))
    const chest = await host.evaluate(()=>{
        for (const enemy of s.enemyTeam.getChildren()) enemy.frozen=true
        const {x,y,id} = s.economy.layout.chests[0]
        s.party.forEach(({unit},i)=>unit.teleportTo(x+(i?24:-24),y+50))
        return id
    })
    await contest(host,guest,chest,'Baú já saqueado.')
    const ground = await host.evaluate(()=>ec.market.ground)
    assert.ok(ground.length)
    await wait(guest,n=>ec.market.ground.length===n,ground.length)
    assert.deepEqual(await guest.evaluate(()=>ec.market.ground),ground)
    await host.evaluate(()=>{
        const {x,y}=s.economy.layout.shop
        s.party.forEach(({unit},i)=>unit.teleportTo(x+(i?24:-24),y+50))
        for(const w of s.economy.authority.players.values()) w.gold=ec.market.offers[0].price
        s.economy.changed()
    })
    await Promise.all([host,guest].map(async page=>{
        await aim(page,'shop')
        await page.keyboard.press('e')
        await wait(page,()=>ec.panel==='shop' && ec.wallet.gold>=ec.market.offers[0].price)
        await zone(page,'offer:0').click()
    }))
    await Promise.all([host,guest].map(page=>zone(page,'Comprar').click()))
    await Promise.all([host,guest].map(page=>wait(page,()=>ec.market.offers[0].sold)))
    const wallets = () => host.evaluate(()=>[...s.economy.authority.players.values()].map(w=>[w.gold,w.inventory.map(i=>i.id)]))
    const before=await wallets()
    assert.equal(before.flatMap(w=>w[1]).length,1)
    assert.equal(before.filter(w=>!w[0]).length,1)
    await guest.evaluate(()=>{
        window.previousLink=s.session.net.links.get('host')
        previousLink.channels.get('state').close()
    })
    await wait(guest,()=>s.session.net.links.get('host')!==previousLink && !s.session.deadline && s.replication.ready && s.session.net.links.get('host')?.channels.get('state')?.readyState==='open')
    await wait(guest,()=>ec.market.offers[0].sold && ec.market.opened.length===1)
    assert.deepEqual(await wallets(),before)
    await shot(guest,label+'-reconectado')
})
