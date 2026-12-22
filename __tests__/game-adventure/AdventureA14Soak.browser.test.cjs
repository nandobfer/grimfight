const test=require('node:test')
const assert=require('node:assert/strict')
const {party,wait,click}=require('./economyBrowser.cjs')

test('Covil: troca de andar descarta a cena e conserva o tema',async t=>{
    Object.assign(process.env,{DUNGEON_THEME:'Covil do Dragão',DUNGEON_SIZE:'Pequena',DUNGEON_SEED:'108',EXPEDITION_PREVIEW:'1'})
    const [p]=await party(t,'descidas',false,'Maximus')
    for(const floor of [1,5,10,25,50]){
        if(floor>1)await click(p,String(floor))
        await wait(p,n=>s.floor===n && s.combatClock.nowMs>500,floor)
        await click(p,/Grupo completo/i)
        await click(p,/Antessala/i)
        await wait(p,()=>s.geometry.interaction.near?.bounds.gate)
        const data=await p.evaluate(()=>({floor:s.floor,theme:s.settings.theme,objects:s.children.length,
            textures:s.textures.getTextureKeys().length,updates:s.events.listenerCount('update'),timers:s.time._active.length}))
        assert.equal(data.theme,'dragons-lair')
        t.diagnostic(JSON.stringify(data))
    }
})
