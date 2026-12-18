import { chromium } from 'playwright'
import { writeFileSync } from 'node:fs'
const [, , label, mode = 'canvas'] = process.argv
const browser = await chromium.launch({ args: mode === 'canvas' ? ['--disable-webgl'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
page.setDefaultTimeout(360000)
page.on('pageerror', console.error)
const requests = []
page.on('request', r => { if (/particles\/(rig\/)?poison/.test(r.url())) requests.push(new URL(r.url()).pathname) })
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
await page.goto(`http://127.0.0.1:${label === 'before' ? 7416 : 7415}/`)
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
    const units = ['lizwan','frank','skeleton','skeleton'].map((name,i) => {
        const u = i < 2 ? CharacterRegistry.create(name,s,name) : MonsterRegistry.create(name,s)
        ;(i < 2 ? s.playerTeam : s.enemyTeam).add(u)
        u.refreshStats()
        u.body.reset(344 + i%2*80, i<2 ? 430 : 382)
        return u
    })
    s.requestStartRound()
    const [liz,frank,a,b] = units
    const events = [], frames = [], samples = []
    let step = 0, time = performance.now(), seed = 114, rollSeed = 114
    Phaser.Math.RND.sow(['114'])
    Math.random = () => (seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
    for (const [index,u] of units.entries()) {
        u.body.reset(344 + index%2*80, index<2 ? 430 : 382)
        u.health = u.maxHealth = 50000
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
            events.push([step,u.x,u.y,args[1].name,args[2],args[5],args[0],damage])
            return damage
        }
    }
    liz.target = a
    frank.target = b
    const crop = document.createElement('canvas')
    crop.width = 196; crop.height = 160
    const live = () => s.children.list.filter(o => ['poison','poison_attack'].includes(o.texture?.key))
    const tick = () => game.step(time += 1000/60,1000/60)
    for(let i=0;i<8;i++) tick()
    if (liz.castAbility() !== false) throw Error('empty cast')
    for(const [preset,speed] of [['normal',1],['low',2],['high',1]]) {
        s.graphicsQuality.setPreset(preset)
        s.setManualGameSpeed(speed)
        let peak = 0, lights = 0, ms = 0
        for(let i=0;i<108;i++,step++) {
            if ([0,20,40].includes(i)) { liz.landAttack(); frank.landAttack() }
            if (i===76) liz.castAbility()
            for(const target of [a,b]) for(const dot of target.statusEffects) dot.update(speed*1000/60)
            const t = performance.now()
            tick()
            ms += performance.now()-t
            peak = Math.max(peak,live().length)
            lights = Math.max(lights,live().filter(o => o.light).length)
            if (mode==='canvas' && i%2===0) {
                crop.getContext('2d').drawImage(game.canvas,-286,-310)
                frames.push(crop.toDataURL().split(',')[1])
            }
        }
        samples.push({preset,speed,peak,lights,stepMs:ms/108})
    }
    liz.landAttack()
    s.resetFloor()
    if (live().length) throw Error('leak')
    return {frames,events,samples,remaining:live().length}
}, mode)
writeFileSync(`/out/${label}-${mode}.json`,JSON.stringify({requests,...data},null,2)+'\n')
frames.forEach((png,i) => writeFileSync(`${label}-${i}.png`,Buffer.from(png,'base64')))
console.log(data.samples,data.events.length)
await browser.close()
