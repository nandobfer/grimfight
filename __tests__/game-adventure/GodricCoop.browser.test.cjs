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
        const {heroParts}=await import("/src/game/systems/Adventure/AdventureHudLayout.ts")
        const hud=s.adventureHud,g=hud.panel.g
        const arc=g.arc,stroke=g.strokePath
        window.indicators={}
        // Observe the foreground arc actually stroked around the guest portrait.
        let pending
        g.arc=function(x,y,r,start,end,reverse,...rest){
            const {hero,s:scale}=hud.layout
            const p=heroParts(hero,scale).portrait
            if(x===p.x+p.width/2 && y===p.y+p.height/2 && r===p.width/2+1.5*scale)
                pending={start,end,reverse}
            return arc.call(this,x,y,r,start,end,reverse,...rest)
        }
        g.strokePath=function(...args){
            const result=stroke.apply(this,args)
            const {mana,capacity}=hud.view
            if(pending && log.includes("lit") && !u.casting && mana>0 && mana<capacity){
                const phase=u.texture.key==="godric_fervor"?"lit":"expired"
                indicators[phase]={...pending,mana,capacity}
            }
            pending=undefined
            return result
        }
        window.sheetLabel=()=>hud.layer==="character" && hud.panel.texts.find(t=>
            t.visible && t.text.startsWith("Divine Fervor · "))?.text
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
        await b.waitForFunction(()=>indicators.lit && indicators.lit.mana>=indicators.lit.capacity/3)
        await b.keyboard.press("c")
        await b.waitForFunction(()=>sheetLabel(),null,{timeout:5000})
        assert.equal(await b.evaluate(()=>u.texture.key==="godric_fervor" && sheetLabel()),"Divine Fervor · Ativa")
    }
    await b.waitForFunction(()=>log.includes("lit")&&log.at(-1)==="normal")
    if(!npc){
        await b.waitForFunction(()=>sheetLabel()==="Divine Fervor · Carregando",null,{timeout:5000})
        await b.keyboard.press("c")
        await b.waitForFunction(()=>indicators.expired,null,{timeout:5000})
        const {lit,expired}=await b.evaluate(()=>indicators)
        console.log({lit,expired})
        for(const sample of [lit,expired]){
            assert.equal(sample.reverse,false)
            assert.equal(sample.start,-Math.PI/2)
            const fraction=(sample.end-sample.start)/(2*Math.PI)
            assert.ok(Math.abs(fraction-(sample===lit?1:sample.mana/sample.capacity))<1e-6)
        }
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
