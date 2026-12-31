const {test}=require("node:test")
const assert=require("node:assert/strict")
const {party,click}=require("./economyBrowser.cjs")
process.env.A08_PREVIEW="1"
test("flush a pending prayer and active attacks, then continue each save",async t=>{
    const [p]=await party(t,"resume",false,"Godric")
    const key="grimfight:adventure:expedition:preview:a08"
    await p.evaluate(async key=>{
        const e=s.enemyTeam.getChildren().find(c=>c.active)
        e.health=e.maxHealth=100000
        h.health=h.maxHealth=10000
        s.formation.configure("fight")
        h.teleportTo(e.x+32,e.y)
        window.saves={}
        s.events.on("postupdate",()=>{
            const state=[...h.statusEffects].find(e=>e.constructor.name==="DivineFervor")?.snapshot()
            if(!state)return
            const attack=h.animator.attackSnapshot()
            const id=state.phase==="prayer"&&state.remaining<240?"prayer":state.phase==="active"&&attack?
                attack.startFrame+1<attack.impact?"before":"after":null
            if(!id||saves[id])return
            s.autosave.request()
            if(!s.autosave.pending||!s.autosave.flush())throw Error(s.expedition.saveError||"queue")
            const raw=localStorage[key]
            const actions=JSON.parse(raw).floor.actors.find(a=>a.name==="godric").actions
            if(actions.fervor?.remaining!==state.remaining)throw Error("stale snapshot")
            if(actions.fervorIndex!==0)throw Error("missing Fervor position in solo save")
            saves[id]={raw,state,attack:actions.attack}
            if(Object.keys(saves).length===3)s.scene.pause()
        })
    },key)
    await p.waitForFunction(()=>Object.keys(saves).length===3,null,{timeout:25000}).catch(async error=>{
        console.log(await p.evaluate(()=>[Object.keys(saves),h.name,h.mana,h.active,h.target?.name,h.frame.name,s.expedition.saveError,[...h.statusEffects].map(e=>e.constructor.name)]))
        throw error
    })
    const saves=await p.evaluate(()=>window.saves)
    for(const [id,{raw,state,attack}] of Object.entries(saves)){
        await p.reload()
        await p.evaluate(async ([key,raw])=>{
            localStorage[key]=raw
            const {EventBus}=await import("/src/game/tools/EventBus.ts")
            EventBus.on("game-ready",scene=>{
                window.s=scene
                window.h=s.hero
                window.restored=[...h.statusEffects].find(e=>e.constructor.name==="DivineFervor")?.snapshot()
                window.hits=0
                h.on("afterAttack",()=>window.hits++)
                h.once("animationcomplete",()=>window.first=window.hits)
            })
        },[key,raw])
        for(const label of ["Jogar","Aventura",/Continuar sozinho/i])await click(p,label)
        await p.waitForFunction(()=>window.s&&!s.loading)
        const restored=await p.evaluate(()=>window.restored)
        console.log(id,state,restored,attack?.startFrame)
        assert.deepEqual(restored,state)
        if(attack){
            await p.waitForFunction(()=>window.first!==undefined)
            assert.equal(await p.evaluate(()=>window.first),id==="before"?1:0)
        }
    }
})
