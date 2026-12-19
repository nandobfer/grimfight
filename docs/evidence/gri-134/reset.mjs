import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const browser = await chromium.launch({args:['--disable-webgl']})
try {
    const page = await browser.newPage({viewport:{width:1152,height:768}})
    page.setDefaultTimeout(300000)
    await page.addInitScript(() => Object.defineProperty(Object.prototype,'removeCanvas',{configurable:true,set(value){
        Object.defineProperty(this,'removeCanvas',{value,writable:true,configurable:true})
        if(this.scene && this.anims && this.textures) window.game=this
    }}))
    await page.goto('http://127.0.0.1:19134')
    await page.getByRole('button',{name:'Nova Masmorra'}).evaluate(button=>button.click())
    await page.waitForFunction(()=>window.game?.scene.getScene('Game')?.playerTeam)
    const results = await page.evaluate(async () => {
        game.loop.sleep()
        const {CharacterRegistry}=await import('/src/game/creature/CharacterRegistry.ts')
        const {SAULO_GAS_EMIT_DISTANCE:distance,SAULO_GAS_EMIT_INTERVAL_MS:interval,SAULO_GAS_CLOUD_DURATION_MS:life}=await import('/src/game/creature/classes/SauloPoisonGas.ts')
        const scene=game.scene.getScene('Game')
        const listeners=()=>scene.events.listenerCount('update')
        const baseline=listeners(), rounds=[]
        for(let round=0;round<4;round++) {
            const owner=CharacterRegistry.create('saulo',scene,String(round))
            owner.refreshStats()
            scene.state='fighting'
            owner.getValidEnemies=()=>[]
            const count=Math.ceil(life/interval)
            const fx=[]
            let peak=0
            for(let i=0;i<count*3;i++) {
                scene.setGameSpeed(i<count?1:2)
                scene.combatClock.advance(interval/scene.combatClock.speed)
                owner.onGasLifecycle(0,interval/scene.combatClock.speed)
                const position=round%2 ? Math.abs(i%10-5) : i
                owner.setPosition(150+position*(distance+1),340)
                owner.gasEmitElapsed+=interval
                owner.tryEmitGasCloud()
                const controller=owner.gasFx
                if(controller.outline)throw Error('unexpected outline')
                for(const planes of controller.entries.values()){
                    if(planes.length!==2)throw Error('missing plane')
                    fx.push(...planes.map(e=>e.sprite))
                }
                peak=Math.max(peak,controller.entries.size)
                if(controller.entries.size!==owner.gasClouds.length)throw Error('multiplicity')
            }
            const age=owner.gasClouds[0].age
            scene.sys.pause()
            game.step(performance.now(),interval)
            if(owner.gasClouds[0].age!==age)throw Error('advanced while paused')
            scene.sys.resume()
            if(round%2) {
                scene.disposeRoundResources()
                if(scene.state!=='fighting'||owner.gasClouds.length||owner.gasFx)throw Error('gas survived disposal')
            }
            scene.state='idle'
            owner.onGasLifecycle(0,interval)
            owner.refreshStats()
            owner.destroy()
            rounds.push({peak,count,residue:fx.some(o=>o.scene || scene.perRoundFx.contains(o)),listeners:listeners()-baseline})
        }
        return rounds
    })
    console.log(results)
    for(const row of results)assert.deepEqual(row,{peak:row.count,count:row.count,residue:false,listeners:0})
} finally { await browser.close() }
