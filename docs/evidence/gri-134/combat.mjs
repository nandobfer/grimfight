import { chromium } from 'playwright'
import { writeFileSync } from 'node:fs'

const [, , label, mode, pacing] = process.argv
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
    const {frames,...data}=await page.evaluate(async ({label,mode,pacing})=>{
        game.loop.sleep()
        const {collectGameCounts}=await import('/src/game/systems/Performance/GamePerformanceProbe.ts')
        const {CharacterRegistry}=await import('/src/game/creature/CharacterRegistry.ts')
        const {MonsterRegistry}=await import('/src/game/creature/monsters/MonsterRegistry.ts')
        const {SAULO_GAS_RADIUS:radius,SAULO_GAS_CLOUD_DURATION_MS:life}=await import('/src/game/creature/classes/SauloPoisonGas.ts')
        const {themes}=await import('/src/game/systems/Arena/ArenaThemeRegistry.ts')
        const s=game.scene.getScene('Game'), after=label==='after', key='fx-saulo-poison-gas'
        const legacy = !after && !s.textures.exists(key)
        const dual = s.textures.exists(key+'-front')
        if(!!game.renderer.gl!==(mode==='webgl')) throw Error('wrong renderer')
        if(after && (!s.textures.exists(key) || !s.textures.exists(key+'-front'))) throw Error('missing gas atlas')
        const graphics = new Set()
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
        if(pacing!=='live')Date.now=()=>clock
        s.physics.world.setFPS(60)
        s.physics.world._elapsed=0
        const events=[],emissions=[],frames=[],samples=[],route=[],resources=[]
        let peakCost, coverage
        // Re-render the frozen Canvas scene without advancing physics, clocks or animations.
        function measurePeak(parts,fronts) {
            const visibleFronts=fronts.filter(f=>f.visible)
            const draw=()=>{
                game.renderer.preRender()
                game.scene.render(game.renderer)
                game.renderer.postRender()
                game.canvas.getContext('2d').getImageData(0,0,1,1)
            }
            const show=mask=>{
                for(const sprite of parts)sprite.setVisible(!!(mask&1))
                for(const sprite of visibleFronts)sprite.setVisible(!!(mask&2))
            }
            const batch=mask=>{
                show(mask)
                const start=now()
                for(let i=0;i<8;i++)draw()
                return (now()-start)/8
            }
            const pairs=[]
            const modes=[0,1,2,3]
            modes.forEach(batch)
            for(let i=0;i<24;i++){
                const row=[]
                for(const m of modes){const mask=(m+i)%4;row[mask]=batch(mask)}
                pairs.push(row)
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
            show(3)
            const crossing=shot(parts)
            const layers=[1,2,3,0].map(mask=>{show(mask);return shot([])[0]})
            show(3)
            // Compare the actual upper edge of the union with the same floor without vapor.
            const centers=parts.map(p=>s.camera.matrix.transformPoint(p.x-s.camera.scrollX,p.y-s.camera.scrollY))
            const extent=radius*s.camera.zoom
            const upper=[]
            for(let x=0;x<canvas.width;x++){
                let top=Infinity
                for(const p of centers){
                    const dx=x+104+.5-p.x
                    if(Math.abs(dx)<extent)top=Math.min(top,p.y-240-Math.sqrt(extent**2-dx**2))
                }
                if(Number.isFinite(top))upper.push([x,Math.ceil(top)])
            }
            const shown=owners.flatMap(o=>[...o.gasFx.entries.values()]).filter(e=>e[1].sprite.visible)
            const subject=units.find(u=>u.active && shown.some(([{sprite:p}])=>Math.hypot(p.x-u.x,p.y-u.y)<30))
            const entry=shown.find(([{sprite:p}])=>Math.hypot(p.x-subject.x,p.y-subject.y)<30)
            const sample=entry[0].sprite
            const veil=entry[1].sprite
            const depth=[sample.depth,subject.depth,veil.depth]
            const order=[sample,subject,veil].map(o=>s.children.list.indexOf(o))
            show(0)
            const [one]=parts, {x,y,frame}=one
            one.setVisible(true)
            one.setPosition(230,395).setFrame(s.textures.get(key).customData.animations.play[0])
            coverage=[...shot([one]),...crossing,...layers]
            one.setPosition(x,y).setFrame(frame.name)
            show(3)
            // Same low-preset scene and rear planes. Isolate the cost of drawing all fronts.
            const skipped=fronts.filter(f=>!f.visible)
            const saved=skipped.map(f=>f.frame.name)
            for(const owner of owners)for(const [cloud,[,front]] of owner.gasFx.entries){
                if(!front.sprite.visible)front.sprite.setFrame(front.frames[Math.floor(cloud.age/life*front.frames.length)])
            }
            const fullBatch=full=>{
                for(const f of skipped)f.setVisible(full)
                return batch(3)
            }
            fullBatch(true);fullBatch(false)
            const comparison=[]
            for(let i=0;i<24;i++){
                const pair=i%2 ? [fullBatch(true),fullBatch(false)].reverse() : [fullBatch(false),fullBatch(true)]
                comparison.push(pair)
            }
            skipped.forEach((f,i)=>f.setVisible(false).setFrame(saved[i]))
            draw()
            const stats=modes.map(m=>{
                const v=pairs.map(p=>p[m]).sort((a,b)=>a-b)
                return {mean:v.reduce((a,b)=>a+b)/v.length,median:median(v),p95:v[22],p99:v[23],delta:median(pairs.map(p=>p[m]-p[0]))}
            })
            return {step,count:parts.length,visibleFronts:visibleFronts.length,preset:'low',depth,order,stats,pairs,upper,
                comparison,medianSaved:median(comparison.map(([low,full])=>full-low))}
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
        if(pacing==='live') {
            const renders=[],raf=[]
            const record=()=>renders.push([performance.now(),a.x,a.y,owners.reduce((n,o)=>n+o.gasClouds.length,0)])
            const start=performance.now()
            game.events.on('postrender',record)
            game.loop.wake()
            await new Promise(resolve=>requestAnimationFrame(function sample(t){
                raf.push(t)
                if(t-start<5000)requestAnimationFrame(sample);else resolve()
            }))
            game.events.off('postrender',record)
            game.loop.sleep()
            if(!renders.some(r=>r[3]) || renders.every(r=>r[1]===renders[0][1]))throw Error('no moving combat')
            return {frames:[],renders,raf,elapsed:performance.now()-start,visible:document.visibilityState,dpr:devicePixelRatio,size:[game.canvas.width,game.canvas.height]}
        }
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
            const fronts=s.children.list.filter(o=>o.texture?.key===key+'-front')
            if(dual && fronts.length!==clouds.length)throw Error('front mismatch')
            if(step%30===0){
                const counts=collectGameCounts(s)
                resources.push([step,clouds.length,parts.length,...['updateListeners','timers','tweens','lights','physicsBodies'].map(k=>counts[k].value)])
            }
            if(!legacy && parts.length!==clouds.length)throw Error('cloud mismatch '+step)
            for(const owner of owners)for(const cloud of owner.gasClouds){
                if(legacy){
                    if(!cloud.graphic?.active || !s.perRoundFx.contains(cloud.graphic))throw Error('missing legacy graphic '+step)
                    graphics.add(cloud.graphic)
                    continue
                }
                const entry=owner.gasFx.entries.get(cloud)
                const {sprite}=dual?entry[0]:entry
                if(dual){
                    const {sprite:f,frames}=entry[1]
                    if(!f.visible && s.graphicsQuality.preset!=='low')throw Error('hidden front outside low preset')
                    if(f.visible && f.frame.name!==frames[Math.floor(cloud.age/life*frames.length)])throw Error('front frame')
                    const grid=s.grid.geometry()
                    const row=Math.floor((cloud.y+(after?radius:0)-grid.top)/grid.cellH)
                    if(f.depth!==Math.max(0,Math.min(grid.rows-1,row))+.5)throw Error('depth')
                }
                if(!parts.includes(sprite)||sprite.x!==cloud.x||sprite.y!==cloud.y)throw Error('position '+step)
                const frames=s.textures.get(key).customData.animations.play
                if(sprite.frame.name!==frames[Math.floor(cloud.age/life*frames.length)])throw Error('frame mismatch '+step)
            }
            if(clouds.length>peak)peak=clouds.length
            peakObjects=Math.max(peakObjects,s.perRoundFx.getLength())
            route.push([step,a.x,a.y,a.speed,a.health,clouds.length])
            if(step>15 && step<370)samples.push([end-start,render-start,end-render])
            if(after && mode==='canvas' && step===302)peakCost=measurePeak(parts,fronts)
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
        if(legacy && (graphics.size!==emissions.length || [...graphics].some(g=>g.scene || s.perRoundFx.contains(g))))throw Error('legacy graphic mismatch or leak')
        if(s.children.list.some(o=>o.texture?.key===key || o.texture?.key===key+'-front'))throw Error('leak')
        const requests=performance.getEntriesByType('resource').map(x=>new URL(x.name).pathname).filter(x=>x.includes('/particles/rig/saulo-'))
        const metrics=samples[0].map((_,i)=>{
            const v=samples.map(row=>row[i]).sort((a,b)=>a-b)
            return [v.reduce((a,b)=>a+b)/v.length,v[Math.floor(v.length*.95)],v[Math.floor(v.length*.99)]]
        })
        if(peakCost && peakCost.count!==peak)throw Error('not peak load')
        return {events,emissions,frames,peak,peakObjects,requests,route,metrics,resources,peakCost,coverage}
    },{label,mode,pacing})
    if(pacing==='live'){
        writeFileSync(`/out/live-${mode}.json`,JSON.stringify(data))
        console.log(data.renders.length,data.raf.length,data.elapsed)
    } else {
    const path=`/out/${label}-${mode}`
    if(data.coverage){
        const names=['isolated','isolated-radius','crossing','crossing-radius','back','front','both','hidden']
        data.coverage.forEach((f,i)=>writeFileSync(`/out/${names[i]}.png`,Buffer.from(f,'base64')))
        delete data.coverage
        console.log(data.peakCost)
    }
    writeFileSync(path+'.json',JSON.stringify(data))
    frames.forEach((f,i)=>writeFileSync(`${path}-${i}.png`,Buffer.from(f,'base64')))
    console.log(data.events.length,data.emissions.length,data.peak,data.peakObjects,data.metrics)
    }
}finally{await browser.close()}
