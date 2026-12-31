const {test}=require("node:test")
const assert=require("node:assert/strict")
const {party}=require("./economyBrowser.cjs")
process.env.A08_PREVIEW="1"
for(const npc of [false,true])test("Fervor "+(npc?"npc":"guest"),async t=>{
    const [a,b]=await party(t,npc?"godric-npc":"godric",true,"Maximus",npc?"Laherce":"Godric")
    if(npc){
        await a.evaluate(()=>s.formation.configure("+godric"))
        await b.waitForFunction(()=>s.formation.npc.size===1)
    }
    for(const p of [a,b])await p.evaluate(()=>{
        window.u=s.playerTeam.getChildren().find(c=>c.name==="godric")
        window.log=[]
        let phase=""
        const play=s.audioDirector.play.bind(s.audioDirector)
        s.audioDirector.play=(key,...args)=>{
            if(key==="divineFervor")log.push("bell")
            return play(key,...args)
        }
        u.on("cast",()=>log.push("cast"))
        s.events.on("postupdate",()=>{
            const next=u.casting?"prayer":u.texture.key==="godric_fervor"?"lit":"normal"
            if(phase!==next){log.push(next);phase=next}
        })
    })
    if(!npc)await b.evaluate(async()=>{
        const {abilityState,abilityRing}=await import("/src/game/systems/Adventure/AdventureCharacterPresentation.ts")
        window.indicators={}
        s.events.on("postupdate",()=>{
            const hud=s.adventureHud
            const hint=hud.panel.zones.find(z=>z.name==="hero-sheet")?.hint
            if(!hint || !log.includes("lit") || u.casting)return
            const {mana,capacity}=hud.view
            // Sample well after prayer, once a fresh mana update has reached the guest.
            if(mana<capacity/3 || mana>=capacity)return
            const active=u.texture.key==="godric_fervor"
            const phase=active?"lit":"expired"
            const state=abilityState(ec.details,mana,capacity)
            const ring=abilityRing(hud.data.details,mana,capacity)
            if(hint.includes(` · ${state} · ${mana}/${capacity}`) && state===(active?"Ativa":"Carregando"))
                indicators[phase]={state,ring,mana,capacity}
        })
    })
    await a.evaluate(()=>{
        const e=s.enemyTeam.getChildren().find(c=>c.active)
        e.health=e.maxHealth=100000
        s.formation.configure("fight")
        u.teleportTo(e.x+32,e.y)
        u.health=u.maxHealth=10000
    })
    await b.waitForFunction(()=>log.includes("lit"))
    if(npc)await a.evaluate(()=>s.replication.snapshot(true))
    else{
        await b.evaluate(()=>s.session.net.links.get("host").channels.get("control").close())
        await a.waitForFunction(()=>!s.session.lobby.members[1].online)
        await a.waitForFunction(()=>s.session.lobby.members[1].online)
    }
    await b.waitForFunction(()=>log.includes("lit")&&log.at(-1)==="normal")
    if(!npc){
        await b.waitForFunction(()=>indicators.expired,null,{timeout:5000})
        const {lit,expired}=await b.evaluate(()=>indicators)
        console.log({lit,expired})
        assert.equal(lit?.state,"Ativa")
        assert.deepEqual(lit.ring,{state:"Ativa",progress:1})
        assert.equal(expired.state,"Carregando")
        assert.deepEqual(expired.ring,{state:"Carregando",progress:expired.mana/expired.capacity})
    }
    for(const p of [a,b]){
        const record=await p.evaluate(()=>log)
        console.log(record)
        assert.equal(record.filter(k=>k==="cast").length,p===a?1:0)
        assert.equal(record.filter(k=>k==="lit").length,1)
        assert.equal(record.filter(k=>k==="bell").length,1)
        assert.ok(record.includes("prayer"))
    }
})
