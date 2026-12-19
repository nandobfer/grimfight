import { chromium } from 'playwright'
import { writeFileSync } from 'node:fs'

const [, , label, mode] = process.argv
const browser = await chromium.launch({args: mode === 'canvas' ? ['--disable-webgl'] : ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try {
    const page = await browser.newPage({viewport:{width:1152,height:768}})
    page.on('pageerror', console.error)
    page.setDefaultTimeout(120000)
    await page.addInitScript(() => {
        performance.setResourceTimingBufferSize(8000)
        Object.defineProperty(Object.prototype,'removeCanvas',{ configurable:true,set(value){
            Object.defineProperty(this,'removeCanvas',{value,writable:true,configurable:true})
            if(this.scene && this.anims && this.textures) window.game=this
        }})
    })
    await page.goto(`http://localhost:${process.env.PORT || 17733}`)
    await page.getByRole('button',{name:'Nova Masmorra'}).click()
    await page.waitForFunction(()=>window.game?.scene.getScene('Game')?.playerTeam)
    const {frames,...data}=await page.evaluate(async ({label,mode})=>{
        game.loop.sleep()
        const {CharacterRegistry}=await import('/src/game/creature/CharacterRegistry.ts')
        const {MonsterRegistry}=await import('/src/game/creature/monsters/MonsterRegistry.ts')
        const {Dot}=await import('/src/game/objects/StatusEffect/Dot.ts')
        const P=(await import(performance.getEntriesByType('resource').find(x=>x.name.includes('/phaser.js?')).name)).default
        const s=game.scene.getScene('Game'), after=label==='after'
        if(!!game.renderer.gl!==(mode==='webgl') || s.textures.exists('fx-nala-serpent-head')!==after) throw Error('renderer or revision')
        s.graphicsQuality.setPreset(mode==='canvas'?'low':'normal')
        for(const team of [s.playerTeam,s.enemyTeam]) for(const u of [...team.getChildren()]) team.remove(u,true,true)
        s.playerTeam.maxBoardWith=()=>5
        const units=['nala','nala','megumin','skeleton','skeleton'].map((name,i)=>{
            const u=i<3?CharacterRegistry.create(name,s,String(i)):MonsterRegistry.create(name,s)
            ;(i<3?s.playerTeam:s.enemyTeam).add(u)
            u.refreshStats()
            return u
        })
        s.roundFlow.start()
        let seed=133,clock=Date.now(),time=performance.now(),step=0,peak=0
        Date.now=()=>clock
        Math.random=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
        P.Math.RND.sow(['133'])
        s.physics.world.setFPS(60)
        s.physics.world._elapsed=0
        const events=[],flight=[],frames=[],zones=[],contacts=[],poisons=[]
        const accelerate=146
        const apply=Dot.prototype.onApply
        Dot.prototype.onApply=function(){
            apply.call(this)
            if(this.abilityName!=='Serpent Volley')return
            const trace={start:step,target:units.indexOf(this.target),pulses:[],expiry:null}
            poisons.push(trace)
            const tick=this.onTick,expire=this.onAfterExpire
            this.onTick=damage=>{trace.pulses.push(step);tick?.call(this,damage)}
            this.onAfterExpire=()=>{trace.expiry=step;expire?.call(this)}
            const update=this.update.bind(this)
            this.update=delta=>{
                if(Math.abs(delta-dt*(step>=accelerate?2:1))>1e-6)throw Error(`wrong poison delta ${step}: ${delta}`)
                update(delta)
            }
        }
        const [a,b,mage,first,last]=units
        units.forEach((u,i)=>{
            // Keep CreatureGroup.preUpdate -> Creature.selfUpdate -> status.tick intact.
            u.withTargetUpdate=u.newTarget=()=>{}
            u.stopMoving()
            u.body.reset(...[[285,520],[430,530],[515,505],[270,280],[475,285]][i])
            u.boardX=u.x; u.boardY=u.y; u.target=first
            u.maxHealth=u.health=10000; u.critChance=0
            u.mana=0 // Start empty so regeneration won't queue another cast during the expiry checks.
            const hit=u.takeDamage.bind(u)
            u.takeDamage=(...args)=>{
                const hp=u.health, result=hit(...args)
                events.push([step,i,args[5],args[2],args[0],result,hp-u.health])
                return result
            }
        })
        const zone=s.add.zone.bind(s.add)
        s.add.zone=(...args)=>{const z=zone(...args); zones.push(z);return z}
        const overlap=s.physics.add.overlap.bind(s.physics.add)
        s.physics.add.overlap=(zone,group,callback,...args)=>{
            if(!zones.includes(zone))return overlap(zone,group,callback,...args)
            return overlap(zone,group,function(...pair){
                const {x,y}=zone.body.center, index=zones.indexOf(zone)
                const lag=Math.hypot(zone.x-x,zone.y-y)
                const old=s.children.list.filter(o=>o.texture?.key==='fx-nala-serpent-splash')
                const result=callback.apply(this,pair)
                if(!zone.active){
                    contacts.push([step,index,x,y,lag])
                    if(after){
                        const added=s.children.list.filter(o=>o.texture?.key==='fx-nala-serpent-splash' && !old.includes(o))
                        if(added.length!==1 || added[0].x!==x || added[0].y!==y)throw Error(`splash offset at ${step}, Zone lag ${lag}`)
                    }
                }
                return result
            },...args)
        }
        const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
        canvas.width=480;canvas.height=360
        const dt=1000/60,render=game.scene.render.bind(game.scene)
        game.scene.render=(...args)=>{if(step%3===0 && step<180)render(...args)}
        first.setVelocityX(44);last.setVelocityX(-38)
        for(;step<315;step++){
            if(step===3)a.landAttack()
            if(step===38)a.castAbility()
            if(step===57)first.die()
            if(step===112){
                s.graphicsQuality.setPreset(mode==='canvas'?'low':'high')
                for(const u of [a,b,mage]){u.target=last;u.castAbility()}
                mage.landAttack()
            }
            if(step===accelerate)s.setGameSpeed(2)
            clock+=dt;game.step(time+=dt,dt)
            const live=zones.filter(z=>z.active && z.body?.isCircle)
            const parts=s.children.list.filter(o=>o.visible && o.texture?.key.startsWith('fx-nala-'))
            peak=Math.max(peak,parts.length)
            for(const z of live){
                const {center,velocity,radius}=z.body
                flight.push([step,zones.indexOf(z),center.x,center.y,velocity.x,velocity.y,radius])
                if(after && !parts.some(o=>o.texture.key.endsWith('head') && Math.hypot(o.x-center.x,o.y-center.y)<.001))throw Error('head lag '+step)
            }
            if(step%3===0 && step<180){
                ctx.drawImage(game.canvas,-144,-220)
                if(step>=69 && step<=81) for(const z of live){
                    const p=s.camera.matrix.transformPoint(z.x-s.camera.scrollX,z.y-s.camera.scrollY)
                    ctx.strokeStyle='#ff44d4';ctx.beginPath();ctx.arc(p.x-144,p.y-220,z.body.radius*s.camera.zoom,0,Math.PI*2);ctx.stroke()
                }
                frames.push(canvas.toDataURL().split(',')[1])
            }
        }
        if(!contacts.some(c=>c[4]>1) || contacts.length!==zones.length || poisons.length!==contacts.length)throw Error(`contacts ${contacts.length}, zones ${zones.length}, poisons ${poisons.length}`)
        if(!poisons.some(p=>p.pulses[0]<accelerate && p.pulses.some(t=>t>=accelerate)) || poisons.some(p=>!p.expiry))throw Error('missing speed transition or expiry')
        s.disposeRoundResources()
        if(!flight.length || !events.some(e=>e[2]==='Serpent Volley') || s.children.list.some(o=>o.texture?.key.startsWith('fx-nala-')))throw Error('scenario failed')
        const requests=performance.getEntriesByType('resource').map(x=>new URL(x.name).pathname).filter(x=>x.includes('/particles/rig/nala-'))
        return {events,flight,frames,peak,requests,contacts,poisons}
    },{label,mode})
    const path=`/out/${label}-${mode}`
    writeFileSync(path+'.json',JSON.stringify(data))
    frames.forEach((f,i)=>writeFileSync(`${path}-${i}.png`,Buffer.from(f,'base64')))
    console.log(data.events.length,data.flight.length,data.peak,data.requests.length)
}finally{await browser.close()}
