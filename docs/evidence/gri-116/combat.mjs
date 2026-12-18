import { chromium } from 'playwright'
import { writeFileSync } from 'node:fs'
const [, , label, mode = 'canvas'] = process.argv
const browser = await chromium.launch({ args: mode === 'canvas' ? ['--disable-webgl'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
page.setDefaultTimeout(360000)
page.on('pageerror', console.error)
const requests = []
page.on('request', r => { if (/particles\/(rig\/)?magic[-_]shield/.test(r.url())) requests.push(new URL(r.url()).pathname) })
await page.addInitScript(() => {
    performance.setResourceTimingBufferSize(5000)
    Object.defineProperty(Object.prototype, 'removeCanvas', {
        configurable: true,
        set(value) {
            Object.defineProperty(this, 'removeCanvas', { value, writable: true, configurable: true })
            if (this.scene && this.textures && this.anims) window.game = this
        },
    })
})
await page.goto('http://127.0.0.1:7616/')
await page.getByRole('button', {name:'Nova Masmorra'}).evaluate(button => button.click())
await page.waitForFunction(() => window.game?.scene.getScene('Game')?.playerTeam)
const { frames, ...data } = await page.evaluate(async mode => {
    game.loop.sleep()
    const { CharacterRegistry } = await import('/src/game/creature/CharacterRegistry.ts')
    const { MonsterRegistry } = await import('/src/game/creature/monsters/MonsterRegistry.ts')
    const Phaser = (await import(performance.getEntriesByType('resource').find(x => x.name.includes('/phaser.js?')).name)).default
    const s = game.scene.getScene('Game')
    if (!!game.renderer.gl !== (mode === 'webgl')) throw Error('renderer')
    for (const team of [s.playerTeam,s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u,true,true)
    const units = ['maximus','lalatina','jacrost','ymir','armored_skeleton','armored_skeleton'].map((name,i) => {
        const u = i < 4 ? CharacterRegistry.create(name,s,name) : MonsterRegistry.create(name,s)
        ;(i < 4 ? s.playerTeam : s.enemyTeam).add(u)
        u.refreshStats()
        u.body.reset(300 + i%2*84, i<4 ? 420 : 330)
        return u
    })
    s.requestStartRound()
    const [max,lala,jac,ymir,a,b] = units
    const events = [], frames = [], samples = []
    let step = 0, time = performance.now(), seed = 114, rollSeed = 114
    Phaser.Math.RND.sow(['114'])
    Math.random = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
    for (const [index,u] of units.entries()) {
        u.body.reset(...[[340,425],[416,425],[320,510],[488,480],[340,337],[462,327]][index])
        u.health = u.maxHealth = 2000
        u.on('gain-shield', value => events.push([step,index,'gain',value,u.shield]))
        u.on('shield-broken', () => events.push([step,index,'break']))
        u.stopMoving()
        u.update = u.selfUpdate = () => {}
        u.manaLocked = true
        // Keep random inputs to the real combat formula independent of ambient FX.
        const roll = u.calculateDamage.bind(u)
        u.calculateDamage = (...args) => {
            const ambient = Math.random
            Math.random = () => (rollSeed = (Math.imul(rollSeed,1664525)+1013904223)>>>0)/4294967296
            try { return roll(...args) } finally { Math.random = ambient }
        }
        const take = u.takeDamage.bind(u)
        u.takeDamage = (...args) => {
            const damage = take(...args)
            events.push([step,index,'hit',args[1].name,args[2],args[0],damage,u.health,u.shield,u.manaLocked])
            return damage
        }
    }
    b.setScale(1.7)
    lala.target = a
    Object.defineProperty(lala,'aura',{value:{placement:'front'},configurable:true})
    s.tweens.getDelta = () => 1000/60
    const crop = document.createElement('canvas')
    crop.width = 320; crop.height = 320
    const live = () => s.children.list.filter(o => o.texture?.key==='magic_shield')
    const seen = new Set()
    const tick = () => game.step(time += 1000/60,1000/60)
    for(let i=0;i<8;i++) tick()
    for(const [preset,speed,count] of [['normal',1,132],['low',2,24],['high',1,24]]) {
        s.graphicsQuality.setPreset(preset)
        s.setManualGameSpeed(speed)
        if (preset==='high') s.graphicsQuality.lightBudget.setLimit(0)
        let peak = 0, lights = 0, ms = 0
        for(let i=0;i<count;i++,step++) {
            if (!i) { max.castAbility(); a.castAbility(); b.castAbility() }
            if (i===5 || i===12 || i===40) max.takeDamage(max.shield*(i===12?2:.25),a,'physical')
            if (step===20) jac.castAbility()
            if (step===45) ymir.castAbility()
            if (step===65) max.castAbility()
            if (step===84) lala.castAbility()
            if (step===94) { max.heal(10); new (await import('/src/game/fx/HolyHeal.ts')).HolyHeal(s,max.x,max.y) }
            for(const fx of live()) if (!seen.has(fx)) {
                seen.add(fx)
                events.push([step,'fx',fx.x,fx.y,fx.scaleX,fx.depth,fx.displayWidth,fx.displayHeight])
            }
            const t = performance.now()
            tick()
            ms += performance.now()-t
            peak = Math.max(peak,live().length)
            lights = Math.max(lights,live().filter(o => o.light).length)
            if (mode==='canvas' && step%2===0) {
                crop.getContext('2d').drawImage(game.canvas,-240,-250)
                frames.push(crop.toDataURL().split(',')[1])
            }
        }
        samples.push({preset,speed,peak,lights,stepMs:ms/count})
    }
    max.castAbility()
    s.resetFloor()
    if (live().length) throw Error('leak')
    return {frames,events,samples,remaining:live().length}
}, mode)
writeFileSync(`/out/${label}-${mode}.json`,JSON.stringify({requests,...data},null,2)+'\n')
frames.forEach((png,i) => writeFileSync(`${label}-${i}.png`,Buffer.from(png,'base64')))
console.log(data.samples,data.events.length)
await browser.close()
