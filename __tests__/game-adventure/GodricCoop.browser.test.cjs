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
    for(const p of [a,b]){
        const record=await p.evaluate(()=>log)
        console.log(record)
        assert.equal(record.filter(k=>k==="cast").length,p===a?1:0)
        assert.equal(record.filter(k=>k==="lit").length,1)
        assert.equal(record.filter(k=>k==="bell").length,1)
        assert.ok(record.includes("prayer"))
    }
})
