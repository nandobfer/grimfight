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
    await page.goto('http://localhost:17733')
    await page.getByRole('button',{name:'Nova Masmorra'}).click()
    await page.waitForFunction(()=>window.game?.scene.getScene('Game')?.playerTeam)
    const {frames,...data}=await page.evaluate(async ({label,mode})=>{
        game.loop.sleep()
        const {CharacterRegistry}=await import('/src/game/creature/CharacterRegistry.ts')
        const {MonsterRegistry}=await import('/src/game/creature/monsters/MonsterRegistry.ts')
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
        const events=[],flight=[],frames=[],zones=[]
        const [a,b,mage,first,last]=units
        units.forEach((u,i)=>{
            u.update=()=>{}
            u.stopMoving()
            u.body.reset(...[[285,520],[430,530],[515,505],[270,280],[475,285]][i])
            u.boardX=u.x; u.boardY=u.y; u.target=first
            u.maxHealth=u.health=10000; u.critChance=0
            const hit=u.takeDamage.bind(u)
            u.takeDamage=(...args)=>{
                const hp=u.health, result=hit(...args)
                events.push([step,i,args[5],args[2],args[0],result,hp-u.health])
                return result
            }
        })
        const zone=s.add.zone.bind(s.add)
        s.add.zone=(...args)=>{const z=zone(...args); zones.push(z);return z}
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
            if(step===146)s.setGameSpeed(2)
            for(const u of units)for(const fx of u.statusEffects)fx.update(dt)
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
        s.disposeRoundResources()
        if(!flight.length || !events.some(e=>e[2]==='Serpent Volley') || s.children.list.some(o=>o.texture?.key.startsWith('fx-nala-')))throw Error('scenario failed')
        const requests=performance.getEntriesByType('resource').map(x=>new URL(x.name).pathname).filter(x=>x.includes('/particles/rig/nala-'))
        return {events,flight,frames,peak,requests}
    },{label,mode})
    const path=`/out/${label}-${mode}`
    writeFileSync(path+'.json',JSON.stringify(data))
    frames.forEach((f,i)=>writeFileSync(`${path}-${i}.png`,Buffer.from(f,'base64')))
    console.log(data.events.length,data.flight.length,data.peak,data.requests.length)
}finally{await browser.close()}
