const assert = require('node:assert/strict')

// The same pointer sequence is used in the recording and the browser test.
module.exports = async function offerFlow(page, touch, record=false) {
    const ready = () => page.waitForFunction(() => !scene.preparation.motion && !scene.preparation.dirty)
    const pause = () => record ? page.waitForTimeout(700) : Promise.resolve()
    const point = (index,details=false) => page.evaluate(({index,details})=>{
        const layout=scene.preparation.layout
        const r=(details?layout.details:layout.offers)[index]
        return [r.x+r.w/2,details?r.y+r.h/2:r.foot-r.size*0.32]
    },{index,details})
    const tap = async (index,details=false) => {
        const xy=await point(index,details)
        if (touch) await page.touchscreen.tap(...xy)
        else await page.mouse.click(...xy)
        await ready()
        await pause()
    }
    await ready()
    const ids=await page.evaluate(()=>{
        window.team=scene.playerTeam
        window.hud=scene.preparation
        window.actions=[]
        const play=hud.purchase.play.bind(hud.purchase)
        hud.purchase.play=(...args)=>{
            play(...args)
            const receipt=args[2]
            actions.push(receipt.reason || (receipt.merge?'merge':receipt.unit?'board':'bench'))
        }
        scene.changePlayerGold(0)
        return team.store.items.map(i=>i.character.id)
    })
    await pause()
    await tap(0,true)
    const drawer=page.locator('.MuiDrawer-paper').last()
    await drawer.waitFor({timeout:6000})
    assert.equal(await drawer.locator('.MuiBadge-badge').first().textContent(),'2')
    assert.deepEqual(await page.evaluate(()=>[actions.length,scene.playerGold,team.store.items[0].sold]),[0,0,false])
    const close=drawer.getByTestId('CloseIcon')
    if(touch) await close.tap(); else await close.click()
    await drawer.waitFor({state:'hidden'})
    await tap(0)
    assert.deepEqual(await page.evaluate(()=>[actions,scene.playerGold,team.store.items[0].sold]),[['refused'],0,false])
    const expected=await page.evaluate(async()=>{
        const {automaticDestination}=await import('/src/game/creature/character/PurchasePlacement.ts')
        const {cell}=automaticDestination(scene.grid.geometry(),team.getChildren())
        scene.changePlayerGold(100)
        return {...scene.grid.cellToCenter(cell.col,cell.row),gold:100-team.store.items[0].cost}
    })
    await tap(0)
    assert.deepEqual(await page.evaluate(id=>{
        const u=team.getById(id)
        if(!u?.visible || !team.store.items[0].sold || hud.zones.some(z=>z.dto?.id===id)) throw Error('Delivery incomplete')
        return {x:u.boardX,y:u.boardY,gold:scene.playerGold}
    },ids[0]),expected)
    await tap(3)
    assert.equal(await page.evaluate(()=>team.getChildren().find(c=>c.name===team.store.items[3].character.name)?.level),2)
    await page.evaluate(async()=>{
        const {CharacterRegistry}=await import('/src/game/creature/CharacterRegistry.ts')
        for(const name of CharacterRegistry.getAllRegistered()) {
            if(team.isBoardFull()) break
            if(team.store.items.some(i=>i.character.name===name) || team.getChildren().some(u=>u.name===name)) continue
            team.add(CharacterRegistry.create(name,scene,'fill-'+name))
        }
        if(!team.isBoardFull()) throw Error('Board should be full')
        bus.emit('toggle-bench')
    })
    await ready()
    await tap(4)
    assert.deepEqual(await page.evaluate(id=>[!!team.bench.getCharacter(id),!!team.getById(id),actions],ids[4]),[true,false,['refused','board','merge','bench']])
    if(!touch) {
        const dest=await page.evaluate(()=>hud.layout.tavern)
        await page.mouse.move(...await point(1))
        await page.mouse.down()
        await page.mouse.move(dest.x,dest.y,{steps:record?22:4})
        await page.mouse.up()
        await ready()
        assert.deepEqual(await page.evaluate(id=>[!!team.bench.getCharacter(id),actions.length],ids[1]),[true,4])
    }
    await pause()
    if(record) return
    // Interrupt repeated refusals, replace the offers, then interrupt a paid delivery.
    await page.evaluate(async()=>{
        scene.changePlayerGold(0)
        hud.update()
        const count=()=>[hud.root.length,scene.events.listenerCount('update'),scene.events.listenerCount('postupdate'),scene.tweens.getTweens().length]
        const before=count()
        for(let i=0;i<6;i++) {
            hud.zones.find(z=>z.source==='store' && z.figure).tap()
            hud.cancel()
        }
        if(String(before)!==String(count())) throw Error(`Resources: ${before} -> ${count()}`)
        scene.changePlayerGold(100)
        team.store.shuffle(false)
    })
    await ready()
    const [index,id,cost]=await page.evaluate(()=>{
        const i=team.store.items.findIndex(o=>!team.bench.wouldLevelUp(o.character.name,o.character.level,o.character.id).wouldLevelUp)
        const o=team.store.items[i]
        return [i,o.character.id,o.cost]
    })
    assert.ok(!ids.includes(id))
    const gold=await page.evaluate(()=>scene.playerGold)
    const next=await point(index)
    if(touch) await page.touchscreen.tap(...next)
    else await page.mouse.click(...next)
    assert.deepEqual(await page.evaluate(id=>{
        hud.cancel()
        const delivered=!!team.bench.getCharacter(id)
        return [delivered,scene.playerGold,hud.purchase.active]
    },id),[true,gold-cost,false])
    await page.evaluate(()=>team.store.shuffle(false))
    await ready()
}
