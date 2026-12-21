const test = require('node:test')
const assert = require('node:assert/strict')
const {party,wait,click,shot} = require('./economyBrowser.cjs')
const {zone} = require('./inventoryCanvas.cjs')
process.env.DUNGEON_SIZE = 'Pequena'
process.env.EXPEDITION_PREVIEW = '1'
const coop = !!process.env.LOCAL_SIGNAL

test('Necrópole: posição, limites, retomada e economia dos guardas comuns', async t=>{
    process.env.DUNGEON_THEME='Necrópole'
    process.env.DUNGEON_SEED='42'
    const pages=await party(t,'guardas',coop,'Maximus')
    const [p]=pages
    const setup=async()=>p.evaluate(async()=>{
        const {Summon}=await import('/src/game/systems/Summon.ts')
        window.raise=()=>Summon.guard(master)
        window.master=s.enemyTeam.getChildren().find(u=>u.name==='skeleton_necromancer')
        if(!master) throw Error('Nenhum necromante')
        window.guards=()=>s.enemyTeam.minions.getChildren().filter(u=>u.active&&u.master===master)
        window.rewards=()=>JSON.stringify([s.economy.authority.snapshot().rewarded,s.economy.authority.snapshot().dice,s.economy.authority.market.ground,s.formation.experience.progress,[...s.economy.authority.players.values()].map(p=>p.gold)])
    })
    await setup()
    const id=await p.evaluate(()=>{
        const u=raise()
        if(!u || raise() || u.getEnemyTeam()!==s.playerTeam || u.target?.team===s.enemyTeam || !master.control.guardClear(u,u)) throw Error('Guarda inválido')
        const before=rewards()
        u.health=0
        u.die()
        if(before!==rewards()) throw Error('Recompensa indevida')
        const second=raise()
        if(!second||second.id===u.id) throw Error('Segunda convocação')
        s.autosave.request()
        if(!s.autosave.flush())throw Error('Falha ao gravar')
        return second.id
    })
    for(const page of pages) await wait(page,id=>s.enemyTeam.minions.getChildren().some(u=>u.id===id && u.master?.name==='skeleton_necromancer'),id)
    if(!coop){
        await p.reload({waitUntil:'domcontentloaded'})
        await p.evaluate(async()=>{
            const {EventBus}=await import('/src/game/tools/EventBus.ts')
            EventBus.on('game-ready',scene=>{window.s=scene;window.h=scene.hero})
        })
        for(const label of ['Jogar','Aventura',/Continuar sozinho/i])await click(p,label)
        await wait(p,()=>window.s && !s.loading && s.combatClock.nowMs>0)
        await setup()
        assert.deepEqual(await p.evaluate(()=>guards().map(u=>u.id)),[id])
    }
    await p.evaluate(()=>h.teleportTo(master.x+45,master.y))
    await shot(p,'necromante')
    if (coop) {
        await p.evaluate(()=>{master.health=0;master.die()})
        for(const page of pages)await wait(page,id=>!s.enemyTeam.minions.getChildren().some(u=>u.id===id),id)
    } else {
        assert.equal(await p.evaluate(()=>{const u=guards()[0];u.health=0;u.die();return !!raise()}),false)
    }
})

for(const label of ['Trono Infernal','Necrópole'])test(`${label}: comprar e vender`,async t=>{
    process.env.DUNGEON_THEME=label
    process.env.DUNGEON_SEED='42'
    const [p]=await party(t,label,coop,'Maximus')
    await p.evaluate(()=>{
        const {x,y}=s.economy.layout.shop
        h.teleportTo(x,y+64)
        s.economy.authority.players.get(s.economy.local.encounter.playerId).gold=100
        s.economy.broadcast()
    })
    await wait(p,()=>s.geometry.interaction.near?.key==='shop')
    await p.keyboard.press('e')
    await wait(p,()=>ec.panel==='shop')
    await zone(p,'offer:0').click()
    await zone(p,'Comprar').click()
    await wait(p,()=>ec.market.offers[0].sold && ec.wallet.inventory.length===1)
    const gold=await p.evaluate(()=>ec.wallet.gold)
    await zone(p,'bag:0').dragTo(zone(p,'offer:1'))
    await wait(p,()=>!ec.wallet.inventory.length)
    assert.ok(await p.evaluate(()=>ec.wallet.gold)>gold)
})
