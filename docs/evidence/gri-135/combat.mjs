import { chromium } from 'playwright'
import { writeFileSync } from 'node:fs'
const [, , label, mode = 'canvas'] = process.argv
const browser = await chromium.launch({ args: mode === 'canvas' ? ['--disable-webgl'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1152, height: 768 } })
page.setDefaultTimeout(360000)
page.on('pageerror', console.error)
const requests = []
page.on('request', r => { if (r.url().includes('/rig/maricuri-')) requests.push(new URL(r.url()).pathname) })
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
await page.goto('http://127.0.0.1:7535/')
await page.getByRole('button', {name:'Nova Masmorra'}).evaluate(button => button.click())
await page.waitForFunction(() => window.game?.scene.getScene('Game')?.playerTeam)
const { frames, ...data } = await page.evaluate(async ({mode,label}) => {
    game.loop.sleep()
    const { CharacterRegistry } = await import('/src/game/creature/CharacterRegistry.ts')
    const { MonsterRegistry } = await import('/src/game/creature/monsters/MonsterRegistry.ts')
    const Phaser = (await import(performance.getEntriesByType('resource').find(x => x.name.includes('/phaser.js?')).name)).default
    const s = game.scene.getScene('Game')
    if (label==='light') s.applyArenaTheme({theme:'celestial-temple',seed:42})
    if (!!game.renderer.gl !== (mode === 'webgl')) throw Error('renderer')
    for (const team of [s.playerTeam,s.enemyTeam]) for (const u of [...team.getChildren()]) team.remove(u,true,true)
    const units = ['maricuri','maricuri','skeleton','skeleton'].map((name,i) => {
        const u = i < 2 ? CharacterRegistry.create(name,s,name+i) : MonsterRegistry.create(name,s)
        ;(i < 2 ? s.playerTeam : s.enemyTeam).add(u)
        u.refreshStats()
        u.body.reset(344 + i%2*80, i<2 ? 430 : 382)
        return u
    })
    s.requestStartRound()
    const [small,large,a,b] = units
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
    small.target = a
    large.target = b
    let destination
    a.randomPointAround = b.randomPointAround = () => destination
    const path = []
    const sprite = s.add.sprite.bind(s.add)
    s.add.sprite = (...args) => {
        const o = sprite(...args), move = o.setPosition.bind(o)
        if(args[2]?.startsWith('fx-maricuri-flask')) {
            o.setPosition = (x,y) => {
                if(o.texture.key.includes('flask')) path.push([step,x,y])
                return move(x,y)
            }
            // The previous renderer stopped translating the vessel at the first burst.
            const texture = o.setTexture.bind(o)
            o.setTexture = (...args) => { path.pop(); return texture(...args) }
        }
        return o
    }
    const graphics = s.add.graphics.bind(s.add)
    s.add.graphics = (...args) => {
        const g = graphics(...args), move = g.translateCanvas.bind(g)
        g.translateCanvas = (x,y) => {path.push([step,x,y]);return move(x,y)}
        return g
    }
    const crop = document.createElement('canvas')
    crop.width = 512; crop.height = 384
    const live = () => s.children.list.filter(o => o.texture?.key?.startsWith('fx-maricuri-'))
    const tick = () => game.step(time += 1000/60,1000/60)
    for(let i=0;i<8;i++) tick()
    const left = s.arena.gridBounds.left
    if (label === 'isolated') {
        // One cloud at a time, from formation until natural expiry, with no overlap.
        for (const caster of [small, large]) {
            destination = {x: 380, y: 326}
            a.body.reset(380, 326)
            if (caster === small) small.landAttack()
            else large.castAbility()
            const alpha = []
            for (let i = 0; live().length && i < 600; i++) {
                tick()
                const cloud = live().find(o => o.texture.key.includes('gas-cloud'))
                if (!cloud) continue
                alpha.push(cloud.alpha)
                if (alpha.length === 1 || alpha.length % 15 === 0) {
                    crop.getContext('2d').drawImage(game.canvas,-124,-134)
                    frames.push(crop.toDataURL().split(',')[1])
                }
            }
            if (live().length || !alpha.length || alpha.at(-1) >= alpha[0] || alpha.some((a,i) => i && a > alpha[i-1])) throw Error('fade')
            samples.push({caster:caster.id,alpha})
        }
        s.resetFloor()
        return {frames,events,samples,path,remaining:live().length}
    }
    for(const [preset,speed] of [['normal',1],['low',2],['high',1]]) {
        s.graphicsQuality.setPreset(preset)
        if (label==='unlit') s.graphicsQuality.lightBudget.setLimit(0)
        s.setManualGameSpeed(speed)
        let peak = 0, lights = 0, ms = 0
        const x = preset==='normal'?310:left, y = label==='light'&&preset==='low'?s.arena.gridBounds.top:326
        const bx = preset==='low'?left:x+155
        small.body.reset(x+35,490); large.body.reset(bx+40,490)
        b.body.reset(bx+35,y+35)
        for(let i=0;i<150/speed;i++,step++) {
            a.body.reset(x+25+100*Math.sin(i*speed/25)**2,y+12)
            if (!i) {
                destination={x,y}; small.landAttack()
                destination={x:bx,y}; large.castAbility()
                if(preset==='high') {destination={x:bx+90,y:y-25};large.castAbility(.5)}
            }
            for(const target of [a,b]) for(const dot of target.statusEffects) dot.update(speed*1000/60)
            const t = performance.now()
            tick()
            ms += performance.now()-t
            peak = Math.max(peak,live().length)
            lights = Math.max(lights,live().filter(o => o.light).length)
            if (mode==='canvas' && i%3===0) {
                crop.getContext('2d').drawImage(game.canvas,-Math.max(0,x-115),-Math.max(0,y-170))
                frames.push(crop.toDataURL().split(',')[1])
            }
        }
        samples.push({preset,speed,peak,lights,capacity:s.graphicsQuality.lightBudget.capacity,stepMs:ms*speed/150})
    }
    small.landAttack()
    s.resetFloor()
    if (live().length) throw Error('leak')
    return {frames,events,samples,path,remaining:live().length}
}, {mode,label})
writeFileSync(`${label}-${mode}.json`,JSON.stringify({requests,...data},null,2)+'\n')
frames.forEach((png,i) => writeFileSync(`${label}-${i}.png`,Buffer.from(png,'base64')))
console.log(data.samples,data.events.length)
await browser.close()
