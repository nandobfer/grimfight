const {test} = require("node:test")
const assert = require("node:assert/strict")
const {party} = require("./economyBrowser.cjs")
process.env.A09_PREVIEW = "1"
process.env.CHROMIUM_GUEST = "1"
process.env.LOCAL_SIGNAL = "1"

async function tower(t,action){
    const b=await require("playwright-core").chromium.launch({executablePath:process.env.CHROME_PATH,args:["--disable-webgl"]})
    t.after(()=>b.close())
    const p=await b.newPage()
    p.on("pageerror",e=>console.error(e.stack))
    await p.goto(process.env.PREVIEW_URL || "http://127.0.0.1:18180",{waitUntil:"domcontentloaded"})
    await p.evaluate(async()=>{
        const {EventBus}=await import("/src/game/tools/EventBus.ts")
        EventBus.on("game-ready",scene=>window.s=scene)
    })
    for(const name of ["Jogar","Torre Infinita",/Masmorra/i]) await p.getByRole("button",{name}).click()
    await p.waitForFunction(()=>window.s?.preparation)
    await p.evaluate(action=>s.previewFate(action,true),action)
    await p.waitForFunction(()=>s.playerTeam.getChildren()[0]?.name==="cassio" && s.state==="fighting")
    return p
}

for(const reset of [false,true])test(reset
    ? "Torre: fragmentos são descartados no reinício da partida"
    : "Torre: fragmentos terminam após a preparação do próximo andar",async t=>{
    const p=await tower(t,"cassio")
    await p.evaluate(reset=>{
        const u=s.playerTeam.getChildren()[0]
        const result=window.victory={start:s.floor,states:[],complete:false}
        const record=state=>result.states.push(state)
        s.events.on("gamestate",record)
        const observe=()=>{
            const burst=s.children.list.find(o=>o.sprite==="fx-last-rites-shatter" && o.active)
            if(!burst || (reset && s.floor===result.start))return
            s.events.off("postupdate",observe)
            burst.once("animationcomplete",()=>{result.complete=true})
            burst.once("destroy",()=>{
                result.end=s.floor
                s.events.off("gamestate",record)
            })
            if(reset){
                result.beforeReset=s.floor
                s.gameOver(false)
                result.afterReset=s.floor
                result.active=burst.active
            }
        }
        s.events.on("postupdate",observe)
        s.events.once("shutdown",()=>{
            s.events.off("postupdate",observe)
            s.events.off("gamestate",record)
        })
        u.once("cast",()=>s.scheduleRoundCall(100,()=>{
            const victim=u.ritual.victim
            for(const enemy of s.enemyTeam.getChildren())if(enemy!==victim)enemy.die()
            victim.health=1
        }))
    },reset)
    await p.waitForFunction(reset=>reset ? window.victory.afterReset!==undefined : window.victory.end!==undefined,reset)
    const result=await p.evaluate(()=>window.victory)
    t.diagnostic(JSON.stringify(result))
    if(reset){
        assert.equal(result.beforeReset,result.start+1)
        assert.equal(result.afterReset,1)
        assert.equal(result.active,false)
        assert.equal(result.complete,false)
        assert.equal(result.end,1)
        return
    }
    assert.equal(result.end,result.start+1)
    assert.deepEqual(result.states,["idle","idle"])
    assert.equal(result.complete,true)
})

test("Torre: congelar após a adaga mantém corpo e equipamento na origem",async t=>{
    const p=await tower(t,"cassio")
    const point=await p.evaluate(async()=>{
        const {Nightedge}=await import("/src/game/systems/Items/completed/Nightedge.ts")
        const {Freeze}=await import("/src/game/objects/StatusEffect/Freeze.ts")
        const u=s.playerTeam.getChildren()[0]
        const item=new Nightedge(s)
        u.equipItem(item,true)
        const position=()=>[u.x,u.y,u.body.x,u.body.y]
        const before=item.sprite.visible
        let origin,hidden,highlighted=false,borderHidden
        const observe=()=>{
            if(!u.ritual && item.border.visible)highlighted=true
            if(u.ritual?.phase==="hidden"){
                origin=position()
                hidden=item.sprite.visible
                borderHidden=item.border.visible
            }
            if(u.ritual?.phase!=="exposed")return
            s.events.off("postupdate",observe)
            const strike=position()
            new Freeze(u,u.ritual.victim,1000).start()
            window.sample={origin,strike,end:position(),frozen:u.frozen,before,hidden,after:item.sprite.visible,
                highlighted,borderHidden,borderAfter:item.border.visible}
        }
        s.events.on("postupdate",observe)
        s.events.once("shutdown",()=>s.events.off("postupdate",observe))
        const rect=s.game.canvas.getBoundingClientRect()
        const camera=s.cameras.main
        const pos=camera.matrix.transformPoint(item.sprite.x-camera.scrollX,item.sprite.y-camera.scrollY)
        return {x:rect.left+pos.x*rect.width/s.scale.width,y:rect.top+pos.y*rect.height/s.scale.height}
    })
    await p.mouse.move(point.x,point.y)
    await p.waitForFunction(()=>window.sample)
    const sample=await p.evaluate(()=>window.sample)
    assert.equal(sample.frozen,true)
    assert.notDeepEqual(sample.origin,sample.strike)
    assert.deepEqual(sample.end,sample.origin)
    assert.deepEqual([sample.before,sample.hidden,sample.after],[true,false,true])
    assert.deepEqual([sample.highlighted,sample.borderHidden,sample.borderAfter],[true,false,false])
    t.diagnostic(JSON.stringify(sample))
})

test("Torre: Cássio troca de vítima e volta à formação",async t=>{
    const p=await tower(t,"cassio-retarget")
    await p.evaluate(()=>{
        window.actor=s.playerTeam.getChildren()[0]
        window.frames=[]
        window.bolts=[]
        s.events.on("postupdate",()=>{
            const e=actor.ritual
            const phase=e?.phase??"ready"
            if(frames.at(-1)?.phase!==phase)frames.push({phase,x:actor.x,y:actor.y,at:s.combatClock.nowMs,victim:e?.victim?.id,hp:e?.victim?.health})
            const bolt=s.projectiles.getChildren().find(o=>o.active && o.owner===actor)
            if(bolt && bolt.body.width>0) bolts.push({width:bolt.body.width,scale:bolt.scaleX,offset:bolt.body.offset.x})
        })
    })
    await p.waitForFunction(()=>frames.some(f=>f.phase==="exposed") && !actor.ritual)
    const result=await p.evaluate(()=>{
        const original=actor.frame.name
        const poses=[]
        const tolerance=.001
        const {bottom,offset}=actor.body
        const base=bottom-actor.y, dy=offset.y, depth=actor.depth
        for(const key of actor.texture.getFrameNames()){
            actor.setFrame(key)
            actor.body.updateFromGameObject()
            actor.updateDepth()
            if(Math.abs(actor.body.bottom-actor.y-base)>tolerance || Math.abs(actor.body.offset.y-dy)>tolerance || actor.depth!==depth)
                throw Error(`Body drift: ${key}`)
            poses.push(key)
        }
        actor.setFrame(original)
        actor.body.updateFromGameObject()
        return {frames,bolt:bolts[0],geometry:{count:poses.length,base,dy,depth,tolerance}}
    })
    assert.ok(result.geometry.count>0)
    const [start,hidden,hit,end]=result.frames
    assert.notEqual(hidden.victim,hit.victim)
    assert.equal(start.x,end.x)
    assert.equal(start.y,end.y)
    assert.equal(result.bolt.width,4)
    if(process.env.RITES_DIR)require("node:fs").writeFileSync(`${process.env.RITES_DIR}/tower.json`,JSON.stringify(result,null,2))
})

for (const coop of [false,true]) test(coop ? "Cássio convidado" : "Cássio solo", async t=>{
    const pages = await party(t,"cassio",coop,coop?"Laherce":"Cássio","Cássio")
    const [p] = pages
    await Promise.all(pages.map(page=>page.evaluate(require("./a09Impacts.cjs"))))
    for (const page of pages) await page.evaluate(()=>{
        window.actor = s.party.find(a=>a.unit.name==="cassio").unit
        window.logRites = []
        window.stills = {}
        window.startMana = []
        window.crosses = new Set()
        window.losses = []
        if(!s.isAdventureReplica) {
            for (const victim of s.enemyTeam.getChildren()) {
                const take = victim.takeDamage.bind(victim)
                victim.takeDamage = (...args)=>{
                    const before = victim.health
                    const result = take(...args)
                    if(args[1]===actor && args[5]===actor.abilityName)
                        losses.push({victim:victim.id,before,after:victim.health,frame:s.game.loop.frame})
                    return result
                }
            }
            const original=actor.startCastingAbility.bind(actor)
            actor.startCastingAbility=()=>{
                const before=actor.mana
                original()
                if(actor.ritual) startMana.push({before,after:actor.mana,max:actor.maxMana})
            }
        }
        s.events.on("postupdate",()=>{
            for(const o of s.perRoundFx.getChildren()) if(o.texture?.key==="fx-last-rites-cross")crosses.add(o)
            const phase = !actor.visible ? "hidden" : actor.casting ? "exposed" : "visible"
            if (phase!==logRites.at(-1)?.phase) logRites.push({phase,at:s.combatClock.nowMs,x:actor.x,y:actor.y,mana:actor.mana,active:actor.active})
            if (phase!=="visible" && !stills[phase] && s.combatClock.nowMs-logRites.at(-1).at>90)
                stills[phase]=s.game.canvas.toDataURL()
        })
    })
    await p.evaluate(async()=>{
        const {EventBus} = await import("/src/game/tools/EventBus.ts")
        for(const u of s.enemyTeam.getChildren()) if(u.active) u.health=u.maxHealth=50000
        EventBus.emit("party-preview","fight")
    })
    const guest = pages.at(-1)
    await guest.mouse.move(800,390)
    await guest.keyboard.press("d")
    try {
        await p.waitForFunction(()=>stills.hidden && stills.exposed && !actor.ritual && crosses.size>=2)
        const actual=await p.evaluate(()=>({hits:impacts.filter(i=>i.source==="Últimos Ritos"),startMana,crosses:crosses.size,losses}))
        assert.equal(actual.crosses,actual.hits.length)
        assert.equal(actual.losses.length,actual.hits.length)
        assert.ok(actual.losses.every((l,i)=>l.before>l.after && l.frame===actual.hits[i].frame))
        assert.ok(actual.hits.length>=2 && actual.hits.every(i=>i.rendered && i.value>0),JSON.stringify(actual))
        assert.ok(actual.startMana.length>=2 && actual.startMana.every(i=>i.before===i.max && !i.after))
        if(coop) await guest.waitForFunction(hits=>hits.every(h=>impacts.some(i=>i.seq===h.seq && i.index===h.index && i.value===h.value)),actual.hits)
        const dir = process.env.RITES_DIR
        if(dir) for(const [phase,data] of Object.entries(await p.evaluate(()=>stills))) {
            require("node:fs").writeFileSync(`${dir}/${coop?"coop":"solo"}-${phase}.png`,Buffer.from(data.split(",")[1],"base64"))
        }
        for(const page of pages) {
            await page.waitForFunction(()=>logRites.some(v=>v.phase==="hidden") && actor.visible)
            const samples = await page.evaluate(()=>logRites)
            assert.ok(samples.every(v=>v.active))
            console.log(JSON.stringify(samples))
            if(dir) require("node:fs").writeFileSync(`${dir}/${coop?"coop":"solo"}-${page===p?"host":"guest"}.json`, JSON.stringify({samples,...(page===p?actual:{hits:await page.evaluate(hits=>impacts.filter(i=>hits.some(h=>h.seq===i.seq)),actual.hits)})},null,2))
        }
    } catch(error) {
        console.log(await p.evaluate(()=>[actor.name,actor.mana,actor.target?.name,actor.health,logRites,s.enemyTeam.getChildren().filter(t=>t.visible).map(t=>[t.name,t.control?.engaged,t.control?.encounterGroup])]))
        throw error
    }
})
