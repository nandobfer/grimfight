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
        const {gate,patrol}=await p.evaluate(()=>{
            const largest=s.groups.reduce((a,b)=>a.agents.length>=b.agents.length?a:b)
            const id=Number(largest.agents[0].actor.id.split(':').at(-2))
            const room=s.layout.rooms.find(r=>r.id===id)
            const frames=[]
            const enemies=s.groups.flatMap(group=>group.agents.map(a=>a.actor))
            let last=performance.now()
            function sample(){
                const now=performance.now(),ids=[]
                for(const u of enemies){
                    if(!u.active || !u.visible || u.health<=0)continue
                    const state=u.control?.behavior?.state
                    if(state==='combat'||state==='pursuit')ids.push(u.id)
                }
                frames.push({ms:now-last,x:h.x,y:h.y,ids,objects:s.children.length,
                    updates:s.events.listenerCount('update'),timers:s.time._active.length})
                last=now
            }
            s.events.on('render',sample)
            window.traversal=()=>{
                s.events.off('render',sample)
                let start=1,best=0,sum=0
                for(let i=1;i<frames.length;i++){
                    sum+=frames[i].ids.length
                    if(i>90)sum-=frames[i-90].ids.length
                    if(i>=90 && sum>best){best=sum;start=i-89}
                }
                const span=frames.slice(start,start+90)
                const times=span.map(f=>f.ms).sort((a,b)=>a-b),mean=times.reduce((a,b)=>a+b,0)/times.length
                const active=span.reduce((a,b)=>a.ids.length>=b.ids.length?a:b)
                return {floor:s.floor,room:id,peak:active.ids,x:active.x,y:active.y,frames:times.length,dense:span.filter(f=>f.ids.length>=2).length,
                    mean,fps:1000/mean,p95:times[85],p99:times[89],objects:active.objects,textures:s.textures.getTextureKeys().length,
                    updates:active.updates,timers:active.timers}
            }
            const b=s.expedition.gate.bounds
            return {gate:{x:b.x+b.width/2,y:b.y+b.height/2},patrol:{x:(room.x+.5)*64,y:(room.y+.5)*64}}
        })
        await p.evaluate(walk,{point:patrol,radius:96})
        await p.evaluate(walk,{point:gate,key:'gate'})
        const route=await p.evaluate(()=>traversal())
        t.diagnostic(JSON.stringify(route))
        assert.equal(route.frames,90)
        assert.ok(route.dense>=10 && route.mean>0 && route.p99>=route.p95)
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
