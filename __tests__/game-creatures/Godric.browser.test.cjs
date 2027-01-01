const {test}=require("node:test")
const assert=require("node:assert/strict")
const {chromium}=require("playwright-core")
const {fillSeed}=require("../game-adventure/lobbyBrowser.cjs")
const url=process.env.PREVIEW_URL??"http://127.0.0.1:18268"
const dir=process.env.GODRIC_VIDEO

for(const mode of ["tower","adventure","npc","holy"])test(mode,async t=>{
    const tower=mode==="tower"||mode==="holy"
    const browser=await chromium.launch({channel:"chromium",args:process.env.WEBGL?["--enable-unsafe-swiftshader"]:["--disable-webgl"]})
    const context=await browser.newContext({viewport:{width:1280,height:720},recordVideo:dir?{dir:"/tmp"}:undefined})
    const page=await context.newPage()
    const errors=[]
    page.on("pageerror",e=>{errors.push(e.message); console.error(e.stack)})
    t.after(async()=>{
        await page.close()
        await context.close()
        if(dir)await page.video().saveAs(`${dir}/${mode}.webm`)
        await browser.close()
        assert.deepEqual(errors,[])
    })
    await page.route("https://fonts.googleapis.com/**",r=>r.abort())
    await page.goto(url+(tower?"":"/?preview=a08"),{waitUntil:"domcontentloaded"})
    if(tower){
        await page.evaluate(mode=>{
            const configuration={mode:"infinite-tower",arenaSizeId:"classic",appearance:{theme:"frozen-cathedral",seed:42}}
            localStorage.progress=JSON.stringify({floor:4,playerGold:15,playerLives:6,configuration})
            const names=mode==="holy"?["melo","lalatina","grok","iago","chichi"]:["godric","melisandre"]
            localStorage.characters=JSON.stringify(names.map((name,i)=>({name,id:name,level:name==="melo"?6:1,boardX:i*64,boardY:0,items:[]})))
        },mode)
        await page.reload({waitUntil:"domcontentloaded"})
    }
    await page.evaluate(async()=>{
        const {EventBus}=await import("/src/game/tools/EventBus.ts")
        EventBus.on("game-ready",scene=>window.s=scene)
    })
    const click=name=>page.getByRole("button",{name,exact:typeof name==="string"}).first().click()
    if(tower)await click("Continuar")
    else{
        await click("Jogar")
        await click("Aventura")
        await click(mode==="npc"?/Maximus/i:/Godric/i)
        await fillSeed(page,"42")
        await click(/Iniciar aventura/i)
    }
    await page.waitForFunction(tower=>window.s?.playerTeam && (tower?s.canPrepare():s.combatClock.nowMs>0),tower,{timeout:60000})
    if(mode==="holy"){
        const result=await page.evaluate(async()=>{
            const {CharacterRegistry}=await import("/src/game/creature/CharacterRegistry.ts")
            const {ItemRegistry}=await import("/src/game/systems/Items/ItemRegistry.ts")
            const team=s.playerTeam,{store,bench}=team
            const definition=CharacterRegistry.definition("godric")
            s.changePlayerGold(100)
            store.items=["a","b","c","d","e"].map(id=>({character:definition.offerDto(id,1),cost:store.getCost(1),sold:false}))
            const buy=id=>store.buy(id,{kind:"bench"})
            if(!buy("a")||!bench.summon("a"))throw Error(`purchase ${team.getHighestLevelChar()} ${!!bench.getCharacter("a")}`)
            const unit=team.getById("a")
            if(!unit.onBenchDrop()||!bench.summon("a")||!store.sell(team.getById("a")))throw Error("sale")
            if(!buy("b")||!bench.summon("b")||!buy("c")||!buy("d"))throw Error("fusion")
            await new Promise(resolve=>s.time.delayedCall(1500,resolve))
            const godric=team.getChildren().find(c=>c.name==="godric")
            const log=[]
            function record(){
                const holy=team.activeTraits.find(t=>t.name==="Holy")
                log.push([holy.activeComp.size,holy.activeStage,godric.manaPerSecond])
            }
            record()
            const items=[]
            for(const id of ["grok","iago","chichi"]){
                const item=ItemRegistry.create({key:"sinergizer",trait:"Holy"},s)
                team.getById(id).equipItem(item)
                await new Promise(resolve=>s.time.delayedCall(550,resolve))
                record()
                items.push(item)
            }
            team.getById("chichi").unequipItem(items[2])
            await new Promise(resolve=>s.time.delayedCall(550,resolve))
            record()
            team.getById("chichi").equipItem(items[2])
            await new Promise(resolve=>s.time.delayedCall(550,resolve))
            record()
            return {level:godric.level,log}
        })
        console.log(result)
        assert.equal(result.level,2)
        assert.deepEqual(result.log.map(r=>r[1]),[2,4,4,6,4,6])
        if(dir)require("node:fs").writeFileSync(`${dir}/holy.json`,JSON.stringify(result,null,2))
        return
    }
    await page.evaluate(async mode=>{
        window.log=[]
        const units=s.playerTeam.getChildren()
        window.hero=units[0]
        if(mode==="npc"){
            s.formation.configure("+godric")
        }
        window.u=s.playerTeam.getChildren().find(c=>c.name==="godric")
        const e=s.enemyTeam.getChildren().find(c=>c.active)
        if(!u || !e)throw Error(JSON.stringify([units.map(x=>x.name),Object.keys(s),s.enemyTeam.getLength()]))
        if(mode==="tower"){
            s.roundFlow.start()
            for(const other of s.enemyTeam.getChildren())other.update=()=>other.stopMoving()
            u.body.reset(340,400)
            units[1].body.reset(255,425)
            e.body.reset(380,400)
            u.target=e
        }else{
            s.formation.configure("fight")
            hero.teleportTo(e.x+32,e.y)
            if(mode==="npc")u.teleportTo(e.x+30,e.y+10)
        }
        e.health=e.maxHealth=100000
        u.health=u.maxHealth=10000
        const start=s.combatClock.nowMs
        const note=event=>log.push({event,t:Math.round(s.combatClock.nowMs-start),mana:u.mana,speed:u.attackSpeed,ap:u.abilityPower})
        const take=e.takeDamage.bind(e)
        e.takeDamage=(amount,actor,type,...args)=>{
            const hp=e.health
            const result=take(amount,actor,type,...args)
            if(actor===u)log.push({type,amount,lost:hp-e.health,source:args[2],t:s.combatClock.nowMs-start})
            return result
        }
        note("start")
        u.on("cast",()=>note("cast"))
        u.on("afterAttack",()=>note("attack"))
        let lit=false
        if(mode==="adventure")u.once("cast",()=>{
            s.autosave.request()
            if(!s.autosave.pending)throw Error("save not queued")
            s.autosave.flush()
            const saved=JSON.parse(localStorage["grimfight:adventure:expedition:preview:a08"])
            if(saved.floor.actors.find(a=>a.name==="godric").actions.fervor.phase!=="prayer")throw Error("prayer missing")
        })
        s.events.on("postupdate",()=>{
            const active=u.texture.key==="godric_fervor"
            if(lit!==active){
                lit=active
                note(lit?"on":"off")
            }
        })
    },mode)
    try{
        await page.waitForFunction(()=>log.some(l=>l.event==="off"),null,{timeout:process.env.WEBGL?180000:60000})
    }finally{
        const data=await page.evaluate(()=>[log,u.active,u.target?.name,u.frame.name,s.state])
        console.log(mode,JSON.stringify(data))
        if(dir)require("node:fs").writeFileSync(`${dir}/${mode}.json`,JSON.stringify(data,null,2))
    }
    assert.equal(await page.evaluate(()=>log.filter(l=>l.event==="cast").length),1)
    const hits=await page.evaluate(()=>log.filter(l=>l.type==="holy"))
    assert.ok(hits.length>0 && hits.every(l=>l.lost>0 && l.source==="Divine Fervor"))
    if(process.env.WEBGL)assert.ok(await page.evaluate(()=>!!s.game.renderer.gl))
    const duration=await page.evaluate(()=>log.find(l=>l.event==="off").t-log.find(l=>l.event==="on").t)
    assert.ok(Math.abs(duration-4000)<130)
})
