const {test}=require("node:test")
const assert=require("node:assert/strict")
const {chromium}=require("playwright-core")
const {fillSeed}=require("../game-adventure/lobbyBrowser.cjs")
const url=process.env.PREVIEW_URL??"http://127.0.0.1:18272"
const dir=process.env.KIRIDO_VIDEO

for(const mode of ["tower","adventure","npc"])test(mode,async t=>{
    const tower=mode==="tower"
    const browser=await chromium.launch({executablePath:process.env.CHROME,channel:"chromium",args:process.env.WEBGL?["--enable-unsafe-swiftshader"]:["--disable-webgl"]})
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
            const names=["kirido","vania"]
            localStorage.characters=JSON.stringify(names.map((name,i)=>({name,id:name,level:1,boardX:i*64,boardY:0,items:[]})))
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
        await click(mode==="npc"?/Maximus/i:/Kirido/i)
        await fillSeed(page,"42")
        await click(/Iniciar aventura/i)
    }
    await page.waitForFunction(tower=>window.s?.playerTeam && (tower?s.canPrepare():s.combatClock.nowMs>0),tower,{timeout:60000})
    await page.evaluate(async ({mode,capturePoses})=>{
        s.graphicsQuality.setPreset(mode==="tower"?"low":mode==="npc"?"high":"normal")
        window.log=[]
        const units=s.playerTeam.getChildren()
        window.hero=units[0]
        if(mode==="npc"){
            s.formation.configure("+kirido")
        }
        window.u=s.playerTeam.getChildren().find(c=>c.name==="kirido")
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
            if(actor===u)log.push({type,amount,hp,after:e.health,lost:hp-e.health,source:args[2],t:s.combatClock.nowMs-start})
            return result
        }
        note("start")
        u.on("cast",()=>note("cast"))
        u.on("afterAttack",()=>note("attack"))
        if(mode==='tower'){
            window.transitions=[]
            window.hiddenHits=0
            let interrupted
            const takeHit=e.takeDamage.bind(e)
            e.takeDamage=(amount,actor,...args)=>{
                if(actor===u){
                    if(u.alpha===0)hiddenHits++
                    if(interrupted)interrupted.visibleImpact=u.alpha>0
                }
                return takeHit(amount,actor,...args)
            }
            const add=s.add.sprite.bind(s.add)
            s.add.sprite=(x,y,key,...args)=>{
                if(key==='fx-kirido-eclipse-slash'||key==='fx-kirido-aurora-slash'){
                    const current=transitions.at(-1)
                    if(current?.ending && u.alpha>0)interrupted=current
                }
                const sprite=add(x,y,key,...args)
                if(key==='kirido'||key==='kirido_dual'){
                    sprite.once('animationstart',anim=>{
                        if(!anim.key.includes('-casting-'))return
                        const sample={key,frames:[],overlap:false}
                        transitions.push(sample)
                        sprite.once('animationcomplete',()=>{sample.completed=true})
                        const strip=document.createElement('canvas')
                        strip.width=384;strip.height=128
                        const render=()=>{
                            const i=sprite.anims.currentFrame.index
                            if(![1,4,7].includes(i))return
                            const c=s.camera,canvas=s.game.canvas
                            const p=c.matrix.transformPoint(sprite.x-c.scrollX,sprite.y-c.scrollY)
                            strip.getContext('2d').drawImage(canvas,Math.round(p.x)-64,Math.round(p.y)-88,128,128,(i-1)/3*128,0,128,128)
                        }
                        if(capturePoses){
                            s.game.events.on('postrender',render)
                            sprite.once('destroy',()=>{
                                s.game.events.off('postrender',render)
                                sample.strip=strip.toDataURL()
                            })
                        }
                        const capture=()=>{
                            if(!sprite.visible||!sprite.alpha)return
                            if(u.alpha!==0)sample.overlap=true
                            sample.frames.push(sprite.anims.currentFrame.index)
                        }
                        s.events.on('prerender',capture)
                        sprite.once('destroy',()=>{
                            s.events.off('prerender',capture)
                            sample.ending=true
                            queueMicrotask(()=>{delete sample.ending;interrupted=undefined})
                        })
                    })
                }
                return sprite
            }
            const {ItemRegistry}=await import('/src/game/systems/Items/ItemRegistry.ts')
            const {Arrow}=await import('/src/game/objects/Projectile/Arrow.ts')
            for(const item of ['guinsoo','krakenslayer'])u.equipItem(ItemRegistry.create(item,s))
            let turn=0
            u.rollDestiny=(faces,n)=>faces===10?(++turn%3===1?10:9):n===2?7:3
            const hit=()=>e.onAttackLand('normal',u,10)
            hit();s.time.delayedCall(520,hit);s.time.delayedCall(1520,hit)
            s.time.delayedCall(2240,()=>{
                const arrow=new Arrow(s,e.x,e.y,e)
                const hp=u.health
                arrow.once('destroy',()=>log.push({event:'arrow',hp,after:u.health,turn}))
                arrow.fire(u)
            })
        }
        s.time.delayedCall(1000,()=>u.gainMana(u.maxMana))
        let lit=false
        if(mode==="adventure")u.once("cast",()=>{
            s.autosave.request()
            if(!s.autosave.pending)throw Error("save not queued")
            s.autosave.flush()
            const saved=JSON.parse(localStorage["grimfight:adventure:expedition:preview:a08"])
            if(saved.floor.actors.find(a=>a.name==="kirido").actions.dual.remaining<=0)throw Error("dual missing")
        })
        s.events.on("postupdate",()=>{
            const active=u.texture.key==="kirido_dual"
            if(lit!==active){
                lit=active
                note(lit?"on":"off")
            }
        })
    },{mode,capturePoses:!!process.env.KIRIDO_POSES})
    try{
        await page.waitForFunction(()=>log.some(l=>l.event==="off"),null,{timeout:process.env.WEBGL?180000:60000})
        if(tower){
            await page.waitForFunction(()=>u.alpha>0 && transitions.some(g=>g.key==='kirido_dual' && g.completed))
            const gestures=await page.evaluate(()=>transitions)
            for(const g of gestures)if(g.strip){
                require('node:fs').writeFileSync(`${process.env.KIRIDO_POSES}/${g.key}.png`,Buffer.from(g.strip.split(',')[1],'base64'))
                delete g.strip
            }
            console.log(gestures)
            assert.deepEqual(gestures.map(g=>g.key),['kirido','kirido_dual'])
            assert.equal(await page.evaluate(()=>hiddenHits),0)
            for(const {frames,overlap,visibleImpact} of gestures){
                assert.equal(overlap,false)
                if(!visibleImpact)assert.ok(frames.includes(1)&&frames.some(i=>i>=3&&i<=5)&&frames.includes(7))
            }
            const shot=await page.evaluate(()=>log.find(l=>l.event==='arrow'))
            assert.equal(shot.turn,4)
            assert.equal(shot.hp,shot.after)
            await page.evaluate(()=>{
                u.gainMana(u.maxMana)
                u.once('cast',()=>s.time.delayedCall(450,()=>u.die()))
                if(u.remaining)s.time.delayedCall(450,()=>u.die())
            })
            await page.waitForFunction(()=>!u.active && !u.remaining)
        }
    }finally{
        const data=await page.evaluate(()=>[log,u.active,u.target?.name,u.frame.name,s.state])
        console.log(mode,JSON.stringify(data).slice(0,850))
        if(dir)require("node:fs").writeFileSync(`${dir}/${mode}.json`,JSON.stringify(data,null,2))
    }
    assert.equal(await page.evaluate(()=>log.filter(l=>l.event==="cast").length),tower?2:1)
    const hits=await page.evaluate(()=>log.filter(l=>l.type==="normal"))
    assert.ok(hits.length>0 && hits.every(l=>l.lost>0 && l.source==="Attack"))
    if(process.env.WEBGL)assert.ok(await page.evaluate(()=>!!s.game.renderer.gl))
    const duration=await page.evaluate(()=>log.find(l=>l.event==="off").t-log.find(l=>l.event==="on").t)
    assert.ok(Math.abs(duration-5000)<130)
})
