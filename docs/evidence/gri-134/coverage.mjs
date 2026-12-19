// Run with Playwright, once against each dual-atlas version. Freeze before toggling layers.
import { chromium } from 'playwright'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const version = process.argv[2] ?? 'v4'
const browser = await chromium.launch({args:['--disable-webgl']})
try {
    const page = await browser.newPage({viewport:{width:1152,height:768}})
    page.setDefaultTimeout(180000)
    await page.addInitScript(()=>Object.defineProperty(Object.prototype,'removeCanvas',{configurable:true,set(value){
        Object.defineProperty(this,'removeCanvas',{value,writable:true,configurable:true})
        if(this.scene && this.anims && this.textures) window.game=this
    }}))
    await page.goto(`http://127.0.0.1:${version==='v4'?19134:19135}`)
    await page.getByRole('button',{name:'Nova Masmorra'}).evaluate(button=>button.click())
    await page.waitForFunction(()=>window.game?.scene.getScene('Game')?.playerTeam)
    const {images,report,performanceSample}=await page.evaluate(async()=>{
        const {CharacterRegistry}=await import('/src/game/creature/CharacterRegistry.ts')
        const {SauloPoisonGasFx}=await import('/src/game/fx/SauloPoisonGasFx.ts')
        const {SAULO_GAS_CLOUD_DURATION_MS:life,SAULO_GAS_RADIUS:radius}=await import('/src/game/creature/classes/SauloPoisonGas.ts')
        const s=game.scene.getScene('Game'), grid=s.grid.geometry(), cam=s.cameras.main
        const x=s.grid.cellToCenter(3,2).x,y=grid.top+3*grid.cellH-3
        const units=['saulo','lucio'].map(id=>{
            const c=CharacterRegistry.create(id,s,id)
            c.refreshStats();c.teleportTo(x,y);c.updateCharUi()
            return c
        })
        s.grid.hideDropOverlay()
        for(const c of units)c.getValidEnemies=()=>[]
        const fx=new SauloPoisonGasFx(s), cloud={x,y,age:0,alive:true}
        fx.add(cloud)
        const [back,front]=fx.entries.get(cloud).map(p=>p.sprite)
        const draws=[], raf=[]
        const track=()=>{cloud.age=(performance.now()-start)%life;fx.sync([cloud]);draws.push(performance.now())}
        const start=performance.now()
        game.events.on('postrender',track)
        await new Promise(resolve=>requestAnimationFrame(function sample(t){
            raf.push(t);if(t-start<2000)requestAnimationFrame(sample);else resolve()
        }))
        game.events.off('postrender',track);game.loop.sleep()
        s.state='fighting';s.grid.hideDropOverlay()
        const performanceSample={width:game.canvas.width,height:game.canvas.height,dpr:devicePixelRatio,visible:document.visibilityState,draws,raf}
        const render=()=>{game.renderer.preRender();game.scene.render(game.renderer);game.renderer.postRender()}
        const tile=document.createElement('canvas');tile.width=tile.height=144
        const ctx=tile.getContext('2d',{willReadFrequently:true}),images={},report=[]
        const snap=(name,c,visible,b,f)=>{
            c.setVisible(visible);back.setVisible(b);front.setVisible(f);render()
            const left=Math.round((x-cam.worldView.x)*cam.zoom)-72,top=Math.round((y-cam.worldView.y)*cam.zoom)-72
            ctx.drawImage(game.canvas,left,top,144,144,0,0,144,144)
            if(name)images[name]=tile.toDataURL()
            return ctx.getImageData(0,0,144,144)
        }
        const diff=(a,b,i)=>Math.max(...[0,1,2].map(k=>Math.abs(a.data[i+k]-b.data[i+k])))
        for(const [index,c] of units.entries()){
            const other=units[1-index];other.teleportTo(x+200,y);other.updateCharUi()
            for(const dy of [0,6,radius+10])for(const age of [.3,.5,.7]){
                c.teleportTo(x,y+dy);c.updateCharUi();cloud.age=life*age;fx.sync([cloud])
                const save=!index&&age===.5&&dy===0
                const floor=snap(save&&'floor',c,false,false,false), unit=snap(save&&'unit',c,true,false,false)
                const rear=snap(save&&'rear',c,true,true,false)
                snap(save&&'front',c,true,false,true)
                const both=snap(save?'both':!index&&age===.5&&`offset-${dy}`,c,true,true,true)
                const pixels=[]
                let barPixels=0,changedBar=0
                for(let i=0;i<unit.data.length;i+=4){
                    const [r,g,b]=unit.data.subarray(i,i+3)
                    // Only solid health fill; antialiased edges also sample the floor behind it.
                    if(r===46 && g===204 && b===113 && !diff(floor,unit,i)){
                        barPixels++;if(diff(unit,both,i))changedBar++
                    }
                }
                for(let i=0;i<unit.data.length;i+=4)if(diff(floor,unit,i)>=12)pixels.push(i)
                const row=i=>Math.floor(i/576),first=row(pixels[0]),last=row(pixels.at(-1))
                const bands=[[0,0,0],[0,0,0],[0,0,0]],map=ctx.createImageData(144,144)
                for(const i of pixels){
                    const t=(row(i)-first)/(last-first), band=bands[t<.3?0:t<.65?1:2],d=diff(rear,both,i)
                    band[0]++;band[1]+=Number(d>=10);band[2]+=d
                    map.data.set([0,d>=10?255:40,80,255],i)
                }
                if(save){ctx.putImageData(map,0,0);images.mask=tile.toDataURL()}
                report.push({index,dy,age,first,last,barPixels,changedBar,depth:[c.depth,front.depth],bands:bands.map(([n,k,sum])=>[n,+(k/n).toFixed(3),+(sum/n).toFixed(2)])})
            }
        }
        fx.destroy()
        return {images,report,performanceSample}
    })
    for(const [name,data] of Object.entries(images))writeFileSync(`${version}-${name}.png`,Buffer.from(data.split(',')[1],'base64'))
    writeFileSync(`${version}-coverage.json`,JSON.stringify({report,performanceSample}))
    for(const r of report)console.log(r.index,r.dy,r.age,r.depth,r.bands)
    for(const r of report) {
        assert(r.bands.every(([n])=>n>0))
        assert(r.barPixels>=100 && !r.changedBar)
        if(version!=='v4')continue
        const [head,torso,legs]=r.bands
        if(!r.dy)assert(legs[1]>=.4 && torso[1]>=.15 && head[2]<15)
        else if(r.dy===6)assert(r.depth[1]>r.depth[0] && torso[1]>0)
        // At the far edge the top of a tall sprite can touch a few translucent pixels.
        else assert(r.bands.every(b=>b[1]<.01 && b[2]<1))
    }
} finally { await browser.close() }
