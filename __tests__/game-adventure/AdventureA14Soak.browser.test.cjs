const test=require('node:test')
const assert=require('node:assert/strict')
const {party,wait,click}=require('./economyBrowser.cjs')
const {pilot}=require('./expeditionExperience.cjs')
const {walk}=require('./expeditionJourney.cjs')

test('Covil: troca de andar descarta a cena e conserva o tema',async t=>{
    Object.assign(process.env,{DUNGEON_THEME:'Covil do Dragão',DUNGEON_SIZE:'Pequena',DUNGEON_SEED:'108',EXPEDITION_PREVIEW:'1'})
    const [p]=await party(t,'descidas',false,'Maximus')
    let baseline
    for(const floor of [1,2,3,4]){
        await wait(p,n=>s.floor===n && s.combatClock.nowMs>500,floor)
        if(floor===1){
            await click(p,/Grupo completo/i)
            await click(p,/Equipamentos/i)
        }
        await click(p,/Antessala/i)
        await wait(p,()=>s.geometry.interaction.near?.bounds.gate)
        await p.keyboard.press('e')
        await click(p,'Enfrentar')
        await wait(p,()=>s.expedition.phase==='battle')
        await p.evaluate(pilot,0)
        const data=await p.evaluate(async()=>{
            const frames=[]
            let last
            const team=s.playerTeam.getChildren(true).length
            for(let i=0;i<=100;i++){
                const now=await new Promise(requestAnimationFrame)
                if(s.expedition.phase!=='battle')break
                if(i>10)frames.push(now-last)
                last=now
            }
            frames.sort((a,b)=>a-b)
            const mean=frames.reduce((a,b)=>a+b,0)/frames.length
            const pct=n=>frames[Math.ceil(n*frames.length)-1]
            return {floor:s.floor,team,theme:s.settings.theme,boss:s.expedition.ruler.name,frames:frames.length,
                mean,fps:1000/mean,p95:pct(.95),p99:pct(.99),objects:s.children.length,
                textures:s.textures.getTextureKeys().length,updates:s.events.listenerCount('update'),timers:s.time._active.length}
        })
        assert.equal(data.theme,'dragons-lair')
        t.diagnostic(JSON.stringify(data))
        baseline??=data
        assert.equal(data.team,6)
        assert.ok(data.frames>=30 && data.mean>0 && data.p99>=data.p95)
        assert.ok(data.updates<=baseline.updates+10 && data.textures<=baseline.textures+30)
        if(floor===4)break
        await p.waitForFunction(()=>journey.result,null,{timeout:180000})
        assert.equal(await p.evaluate(()=>journey.result.phase),'won')
        const point=await p.evaluate(()=>({x:s.expedition.center.x,y:s.expedition.center.y-190}))
        await p.evaluate(walk,{point,key:-500})
        await p.keyboard.press('e')
        await click(p,'Descer')
    }
})
