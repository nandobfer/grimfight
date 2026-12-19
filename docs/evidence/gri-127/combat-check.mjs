import { chromium } from 'playwright'
import { writeFileSync } from 'node:fs'
const [, , label, mode] = process.argv
const browser = await chromium.launch({args: mode === 'canvas' ? ['--disable-webgl'] : ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try {
    const page = await browser.newPage({viewport:{width:1152,height:768}})
    page.setDefaultTimeout(180000)
    page.on('pageerror', console.error)
    await page.addInitScript(() => {
        Object.defineProperty(Object.prototype,'removeCanvas',{configurable:true,set(value){
            Object.defineProperty(this,'removeCanvas',{value,writable:true,configurable:true})
            if (this.scene && this.anims && this.textures) window.game = this
        }})
    })
    await page.goto('http://127.0.0.1:17427/')
    await page.getByRole('button',{name:'Nova Masmorra'}).click()
    await page.waitForFunction(()=>window.game?.scene.getScene('Game')?.playerTeam)
    const data = await page.evaluate(async ({label,mode})=>{
        const { CharacterRegistry } = await import('/src/game/creature/CharacterRegistry.ts')
        const { MonsterRegistry } = await import('/src/game/creature/monsters/MonsterRegistry.ts')
        const s = game.scene.getScene('Game'), w = s.physics.world
        if (!!game.renderer.gl !== (mode==='webgl') || s.textures.exists('fx-flaming-orb') !== (label!=='before')) throw Error('revision/renderer')
        game.loop.sleep()
        for (const team of [s.playerTeam,s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u,true,true)
        const units = ['banguela','banguela','megumin','skeleton','skeleton','skeleton'].map((name,i)=>{
            const u = i<3 ? CharacterRegistry.create(name,s,'u'+i) : MonsterRegistry.create(name,s)
            ;(i<3?s.playerTeam:s.enemyTeam).add(u)
            u.refreshStats()
            u.body.reset([265,500,380][i%3],i<3?480:245)
            return u
        })
        s.requestStartRound()
        for (const u of units) {
            u.stopMoving()
            u.update = u.selfUpdate = ()=>{}
            u.manaLocked=true
            u.health=u.maxHealth=50000
            u.tryCrit=()=>false
            u.minDamageMultiplier=u.maxDamageMultiplier=1
        }
        w.setFPS(60)
        w._elapsed=0
        w.setFPS=()=>w
        const [a,b,m,t,v,z]=units
        a.target=t; b.target=v; m.target=z
        let time=performance.now(), step=0, seed=127
        const frames=[], shots=[], hits=[], resources=[], draws=[]
        const review = label.startsWith('exit-'), transition=[], numbers=[]
        const revision = review || ['v1','v2'].includes(label), flights=[], impacts=[]
        if (revision) {
            const {Fireball}=await import('/src/game/objects/Projectile/Fireball.ts')
            const fire=Fireball.prototype.fire, fx=s.onHitFx
            const visual=p=>({pos:[p.x,p.y],scale:p.scaleX,origin:[p.originX,p.originY],visible:p.visible&&p.active&&p.alpha>0})
            Fireball.prototype.fire=function(...args){
                const p=fire.apply(this,args), body=p.body
                const flight={caster:units.indexOf(p.owner),launch:step}
                flights.push(flight)
                w.once('worldstep',()=>{
                    flight.first={step,x:body.x,y:body.y,width:body.width,height:body.height,center:[body.center.x,body.center.y],velocity:[body.velocity.x,body.velocity.y]}
                    s.events.once('postupdate',()=>Object.assign(flight.first,visual(p),{
                        renderedCenter:[body.x+body.width/2,body.y+body.height/2]
                    }))
                })
                const hit=p.onHit.bind(p)
                p.onHit=u=>{
                    flight.contact={step,...visual(p),victim:units.indexOf(u),point:[u.x,u.y]}
                    return hit(u)
                }
                return p
            }
            s.onHitFx=function(type,x,y,u){
                const effect=fx.call(this,type,x,y,u)
                impacts.push({step,type,victim:units.indexOf(u),frame:effect?.frame?.name,x:effect?.x,y:effect?.y})
                return effect
            }
        }
        const count=()=>resources.push({step,fx:s.perRoundFx.getLength(),projectiles:s.projectiles.getLength(),lights:s.lights.getLightCount(),budget:s.graphicsQuality.lightBudget.inUse,timers:s.time._active.length+s.time._pendingInsertion.length,tweens:s.tweens.getTweens().length,colliders:w.colliders.getActive().length})
        const crop=document.createElement('canvas')
        crop.width=460; crop.height=400
        function tick(capture=true){
            step++
            game.step(time+=1000/60,1000/60)
            if (label==='exit-10x' ? step>=49 && step<=51 : review && step>=66 && step<=76) {
                crop.getContext('2d').drawImage(game.canvas,-150,-190)
                transition.push(crop.toDataURL().split(',')[1])
            }
            if(capture && step%2===0){
                crop.getContext('2d').drawImage(game.canvas,-150,-190)
                frames.push(crop.toDataURL().split(',')[1])
            }
        }
        for (const u of [t,v,z]) {
            const take=u.takeDamage.bind(u)
            u.takeDamage=(value,owner,type,crit,ability,name,...rest)=>{
                const hp=u.health
                const entries=()=>s.children.list.filter(e=>e.visible && e.front && e.back)
                const previous=review ? entries() : []
                const result=take(value,owner,type,crit,ability,name,...rest)
                if(review && (owner===a||owner===b)) {
                    const added=entries().filter(e=>!previous.includes(e))
                    const [entry]=added
                    const tint=type==='normal'?0xf2eee3:0xff6b6b
                    if(added.length!==1 || entry.front.text!==String(Math.round(hp-u.health)) || entry.front.tintTopLeft!==tint ||
                        Math.abs(entry.x-u.x)>2 || entry.y!==u.y-18 || !entry.front.visible || entry.alpha!==1 ||
                        !impacts.some(e=>e.step===step && e.frame==='firehit-0' && e.x===u.x && e.y===u.y)) throw Error('damage display '+JSON.stringify([step,added.length,entry?.front.text,entry?.front.tintTopLeft,entry?.x,entry?.y]))
                    numbers.push({step,type,text:entry.front.text,tint:entry.front.tintTopLeft.toString(16),x:entry.x,y:entry.y,target:[u.x,u.y],lost:hp-u.health})
                }
                if(owner===a||owner===b) hits.push([step,units.indexOf(u),units.indexOf(owner),value,type,crit,name,hp-u.health])
                return result
            }
        }
        function cast(u){
            const old=Math.random, delay=s.time.delayedCall, delays=[]
            Math.random=()=>{const n=(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32; draws.push(n); return n}
            s.time.delayedCall=function(ms,...args){delays.push(ms);return delay.call(this,ms,...args)}
            const start=s.perRoundFx.getLength(), index=s.projectiles.getLength()
            try {u.castAbility()} finally {Math.random=old;s.time.delayedCall=delay}
            const orbs=s.perRoundFx.getChildren().slice(start)
            for(const [i,p] of s.projectiles.getChildren().slice(index).entries()){
                const orb=orbs[i], fire=p.fire.bind(p)
                const shot={caster:units.indexOf(u),point:[orb.x,orb.y],delay:delays[i]}
                shots.push(shot)
                p.fire=(target,x,y)=>{
                    const result=fire(target,x,y)
                    shot.launch=[step,units.indexOf(target),x,y,p.body.velocity.x,p.body.velocity.y,p.body.width,p.body.height]
                    if (label==='exit-10x') {
                        shot.renders=[]
                        const record=()=>{
                            if (!p.active) return
                            const distance=Math.hypot(p.x-x,p.y-y)
                            shot.renders.push({step,distance,orb:orb.active?orb.alpha:0,fireball:p.alpha})
                            if (orb.active && (orb.x!==p.x || orb.y!==p.y)) throw Error('misaligned core')
                            if (orb.active) s.events.once('render',record)
                        }
                        s.events.once('render',record)
                    }
                    return result
                }
            }
        }
        for(let i=0;i<6;i++)tick(false)
        count()
        a.landAttack()
        if(revision && flights.length!==1) throw Error('Restart Vite before capture: stale Fireball module')
        for(let i=0;i<42;i++) tick()
        cast(a);cast(b);count()
        if (label==='exit-10x') {
            s.setManualGameSpeed(10)
            for(let i=0;i<16;i++) tick()
            count()
            const fast=shots.filter(o=>o.renders?.find(r=>r.distance>0)?.distance>=48)
            if (fast.length!==shots.length || !fast.length || fast.some(o=>!o.renders.some(r=>r.orb>0 && r.fireball>0 && r.fireball<1)))
                throw Error(JSON.stringify(shots))
            return {shots,hits,resources,transition}
        }
        for(let i=0;i<118;i++){
            if(i===10)m.landAttack()
            if(i===16)s.graphicsQuality.setPreset('high')
            if(i===27)b.emit('died')
            if(i===30)m.castAbility()
            if(i===36)s.graphicsQuality.setPreset('low')
            if(i===45)s.setManualGameSpeed(2)
            tick()
        }
        count()
        s.clearFloor();tick(false);count()
        if(!hits.length||!shots.some(o=>!o.launch)||resources.at(-1).fx||resources.at(-1).projectiles)throw Error(JSON.stringify({hits,shots,resources}))
        return {frames,shots,hits,draws,resources,...(revision?{flights,impacts}:{}),...(review?{transition,numbers}:{})}
    },{label,mode})
    writeFileSync(`/out/${label}-${mode}.json`,JSON.stringify(data))
    console.log(label,mode,data.hits,data.resources)
} finally {await browser.close()}
