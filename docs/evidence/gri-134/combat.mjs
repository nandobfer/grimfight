import { chromium } from 'playwright'
import { writeFileSync } from 'node:fs'

const [, , label, mode] = process.argv
const browser = await chromium.launch({args: mode === 'canvas' ? ['--disable-webgl'] : ['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
try {
    const page = await browser.newPage({viewport:{width:1152,height:768}})
    page.on('pageerror', console.error)
    page.setDefaultTimeout(300000)
    await page.addInitScript(() => {
        performance.setResourceTimingBufferSize(8000)
        Object.defineProperty(Object.prototype,'removeCanvas',{ configurable:true,set(value){
            Object.defineProperty(this,'removeCanvas',{value,writable:true,configurable:true})
            if(this.scene && this.anims && this.textures) window.game=this
        }})
    })
    await page.goto(`http://127.0.0.1:${label==='before'?19135:19134}`)
    await page.getByRole('button',{name:'Nova Masmorra'}).evaluate(button=>button.click())
    await page.waitForFunction(()=>window.game?.scene.getScene('Game')?.playerTeam)
    const {frames,...data}=await page.evaluate(async ({label,mode})=>{
        game.loop.sleep()
        const {collectGameCounts}=await import('/src/game/systems/Performance/GamePerformanceProbe.ts')
        const {CharacterRegistry}=await import('/src/game/creature/CharacterRegistry.ts')
        const {MonsterRegistry}=await import('/src/game/creature/monsters/MonsterRegistry.ts')
        const {SAULO_GAS_RADIUS:radius,SAULO_GAS_CLOUD_DURATION_MS:life}=await import('/src/game/creature/classes/SauloPoisonGas.ts')
        const {themes}=await import('/src/game/systems/Arena/ArenaThemeRegistry.ts')
        const s=game.scene.getScene('Game'), after=label==='after', key='fx-saulo-poison-gas'
        if(!!game.renderer.gl!==(mode==='webgl') || !s.textures.exists(key)) throw Error('renderer or atlas')
        s.graphicsQuality.setPreset(mode==='canvas'?'low':'normal')
        if(mode==='webgl')s.applyArenaTheme({theme:themes[2].id,seed:42})
        for(const team of [s.playerTeam,s.enemyTeam]) for(const u of [...team.getChildren()]) team.remove(u,true,true)
        s.playerTeam.maxBoardWith=()=>5
        s.playerTeam.tryMerge=()=>{} // retain the three independent emitters
        const units=['saulo','saulo','saulo','lizwan','skeleton','skeleton'].map((name,i)=>{
            const u=i<4?CharacterRegistry.create(name,s,String(i)):MonsterRegistry.create(name,s)
            ;(i<4?s.playerTeam:s.enemyTeam).add(u)
            u.refreshStats()
            return u
        })
        s.roundFlow.start()
        const [a,b,c,liz,first,last]=units, owners=[a,b,c]
        let clock=Date.now(),time=performance.now(),step=0,peak=0,peakObjects=0
        Date.now=()=>clock
        s.physics.world.setFPS(60)
        s.physics.world._elapsed=0
        const events=[],emissions=[],frames=[],samples=[],route=[],resources=[]
        let peakCost, coverage
        // Re-render the frozen Canvas scene without advancing physics, clocks or animations.
        function measurePeak(parts) {
            const draw=()=>{
                game.renderer.preRender()
                game.scene.render(game.renderer)
                game.renderer.postRender()
                game.canvas.getContext('2d').getImageData(0,0,1,1)
            }
            const batch=visible=>{
                for(const sprite of parts)sprite.setVisible(visible)
                const start=now()
                for(let i=0;i<8;i++)draw()
                return (now()-start)/8
            }
            const pairs=[]
            batch(false);batch(true)
            for(let i=0;i<24;i++){
                const first=batch(i%2===0),second=batch(i%2!==0)
                pairs.push(i%2?[first,second]:[second,first]) // hidden, visible
            }
            const median=values=>{
                values.sort((a,b)=>a-b)
                return (values[11]+values[12])/2
            }
            const shot=(sprites)=>{
                draw()
                ctx.drawImage(game.canvas,-104,-240)
                const raw=canvas.toDataURL().split(',')[1]
                for(const sprite of sprites){
                    const p=s.camera.matrix.transformPoint(sprite.x-s.camera.scrollX,sprite.y-s.camera.scrollY)
                    ctx.strokeStyle='#ff60bd';ctx.beginPath();ctx.arc(p.x-104,p.y-240,radius*s.camera.zoom,0,Math.PI*2);ctx.stroke()
                }
                return [raw,canvas.toDataURL().split(',')[1]]
            }
            const crossing=shot(parts)
            const [one]=parts, {x,y,frame}=one
            for(const sprite of parts)sprite.setVisible(sprite===one)
            one.setPosition(230,395).setFrame(s.textures.get(key).customData.animations.play[0])
            coverage=[...shot([one]),...crossing]
            one.setPosition(x,y).setFrame(frame.name)
            for(const sprite of parts)sprite.setVisible(true)
            draw()
            return {step,count:parts.length,preset:'low',hidden:median(pairs.map(p=>p[0])),visible:median(pairs.map(p=>p[1])),pairedDelta:median(pairs.map(([a,b])=>b-a)),pairs}
        }
        units.forEach((u,i)=>{
            if(i>=3)u.withTargetUpdate=u.newTarget=()=>{}
            u.stopMoving()
            u.body.reset(...[[240,420],[245,345],[495,450],[480,500],[290,345],[438,378]][i])
            u.boardX=u.x;u.boardY=u.y;u.target=i<4?last:liz
            u.maxHealth=100000;u.health=80000;u.critChance=0;u.mana=0
            u.minDamageMultiplier=u.maxDamageMultiplier=1
            const hit=u.takeDamage.bind(u)
            u.takeDamage=(...args)=>{
                const result=hit(...args)
                events.push([step,i,units.indexOf(args[1]),args[5],args[0],result])
                return result
            }
            if(i<3){
                const spawn=u.createGasCloud.bind(u)
                u.createGasCloud=(x,y)=>{emissions.push([step,i,x,y]);spawn(x,y)}
                u.createRandomRunawayDirection=()=>({x:1,y:0})
            }
        })
        const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
        canvas.width=560;canvas.height=300
        const dt=1000/60, now=()=>performance.now()
        let render=0
        game.events.on('prerender',()=>{render=now()})
        for(;step<480;step++){
            if(step===85)first.die()
            if(step===120){s.setGameSpeed(2);s.graphicsQuality.setPreset('high')}
            if(step===200){a.target=last;a.castAbility();last.target=a}
            if(step===290)s.graphicsQuality.setPreset('low')
            if(step===370)for(const u of owners)u.die()
            const start=now()
            clock+=dt;game.step(time+=dt,dt)
            const end=now()
            const clouds=owners.flatMap(u=>u.gasClouds)
            const parts=s.children.list.filter(o=>o.texture?.key===key)
            if(step%30===0){
                const counts=collectGameCounts(s)
                resources.push([step,clouds.length,parts.length,...['updateListeners','timers','tweens','lights','physicsBodies'].map(k=>counts[k].value)])
            }
            if(parts.length!==clouds.length)throw Error('cloud mismatch '+step)
            for(const owner of owners)for(const cloud of owner.gasClouds){
                if(!!owner.gasFx.outline===after)throw Error('unexpected revision')
                const {sprite}=owner.gasFx.entries.get(cloud)
                if(!parts.includes(sprite)||sprite.x!==cloud.x||sprite.y!==cloud.y)throw Error('position '+step)
                const frames=s.textures.get(key).customData.animations.play
                if(sprite.frame.name!==frames[Math.floor(cloud.age/life*frames.length)])throw Error('frame mismatch '+step)
            }
            if(clouds.length>peak)peak=clouds.length
            peakObjects=Math.max(peakObjects,s.perRoundFx.getLength())
            route.push([step,a.x,a.y,a.speed,a.health,clouds.length])
            if(step>15 && step<370)samples.push([end-start,render-start,end-render])
            if(after && mode==='canvas' && step===302)peakCost=measurePeak(parts)
            if(step%6===0){
                ctx.drawImage(game.canvas,-104,-240)
                if(step===180)for(const cloud of clouds){
                    const p=s.camera.matrix.transformPoint(cloud.x-s.camera.scrollX,cloud.y-s.camera.scrollY)
                    ctx.strokeStyle='#ff60bd';ctx.beginPath();ctx.arc(p.x-104,p.y-240,radius*s.camera.zoom,0,Math.PI*2);ctx.stroke()
                }
                frames.push(canvas.toDataURL().split(',')[1])
            }
        }
        if(!events.length || !peak || owners.some(u=>u.gasClouds.length))throw Error('combat or expiry')
        s.disposeRoundResources()
        if(s.children.list.some(o=>o.texture?.key===key))throw Error('leak')
        const requests=performance.getEntriesByType('resource').map(x=>new URL(x.name).pathname).filter(x=>x.includes('/particles/rig/saulo-'))
        const metrics=samples[0].map((_,i)=>{
            const v=samples.map(row=>row[i]).sort((a,b)=>a-b)
            return [v.reduce((a,b)=>a+b)/v.length,v[Math.floor(v.length*.95)],v[Math.floor(v.length*.99)]]
        })
        if(peakCost && peakCost.count!==peak)throw Error('not peak load')
        return {events,emissions,frames,peak,peakObjects,requests,route,metrics,resources,peakCost,coverage}
    },{label,mode})
    const path=`/out/${label}-${mode}`
    if(data.coverage){
        const names=['isolated','isolated-radius','crossing','crossing-radius']
        data.coverage.forEach((f,i)=>writeFileSync(`/out/${names[i]}.png`,Buffer.from(f,'base64')))
        delete data.coverage
        console.log(data.peakCost)
    }
    writeFileSync(path+'.json',JSON.stringify(data))
    frames.forEach((f,i)=>writeFileSync(`${path}-${i}.png`,Buffer.from(f,'base64')))
    console.log(data.events.length,data.emissions.length,data.peak,data.peakObjects,data.metrics)
}finally{await browser.close()}
