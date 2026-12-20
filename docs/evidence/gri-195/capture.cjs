const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
const path = require('node:path')
const before = !!process.env.BEFORE
const viewports = [[1280,720],[390,844],[844,390],[1920,1080],[800,360],[360,800],[640,200],[640,140]]

async function capture(browser, webgl) {
    const context = await browser.newContext({ hasTouch: !webgl, viewport: {width:1280,height:720},
        ...(!before && !webgl ? {recordVideo:{dir:'/tmp',size:{width:1280,height:720}}} : {}) })
    const page = await context.newPage()
    page.setDefaultTimeout(90000)
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.addInitScript(() => {
        let n = 104
        Math.random = () => (n = (Math.imul(n,1664525)+1013904223) >>> 0) / 4294967296
    })
    await page.goto(process.env.PREVIEW_URL || 'http://localhost:7695')
    await page.evaluate(async () => {
        window.bus = (await import('/src/game/tools/EventBus.ts')).EventBus
        window.themes = (await import('/src/game/systems/Arena/ArenaThemeRegistry.ts')).themes
        window.presets = (await import('/src/game/systems/Arena/ArenaPresets.ts')).arenas
        window.reg = (await import('/src/game/creature/CharacterRegistry.ts')).CharacterRegistry
        bus.on('game-ready', s => window.scene = s)
    })
    for (const name of ['Jogar','Torre Infinita',/Masmorra/i]) await page.getByRole('button',{name}).click()
    const ready = () => page.waitForFunction(() => window.scene?.preparation && scene.sys.isActive() && !scene.preparation.motion && !scene.preparation.dirty)
    const shot = name => page.screenshot({path:path.join(__dirname,`${name}.png`)})
    await ready()
    assert.equal(await page.evaluate(()=>!!scene.game.renderer.gl),webgl)
    for (const i of before ? [0] : webgl ? [1,2,3,4] : [0,5,6,7]) {
        const [width,height] = viewports[i]
        await page.setViewportSize({width,height})
        const theme = await page.evaluate(async i => {
            const preset = presets[i%3], appearance = {theme:themes[i].id,seed:42}
            if (scene.arena.definition !== preset) await new Promise(resolve => {
                bus.once('game-ready',()=>resolve())
                scene.applyArena(i%3 ? preset : null,false,appearance)
            })
            scene.applyArenaTheme(appearance)
            const team = scene.playerTeam
            const field = team.getById('field')
            const [a,b,c,d] = ['frank','jadis','dracula','vania','sorita','clover'].filter(n=>!team.getChildren().some(u=>u!==field && u.name===n))
            const dto = (name,id) => reg.definition(name).offerDto(id,1)
            team.bench.characters = [dto(c,'reserve'),dto(d,'one'),dto(d,'two')]
            if (!field) {
                team.bench.characters.push(dto(b,'field'))
                if (!team.bench.summon('field')) throw Error('Cannot deploy')
            }
            team.bench.save()
            team.store.items = [a,b,c,d,c].map((name,j)=>({character:dto(name,`offer-${i}-${j}`),sold:j===4,cost:team.store.getCost(1)}))
            scene.changePlayerGold(10)
            bus.emit('character-store',team.store.items)
            return appearance.theme
        },i)
        await ready()
        if (!before) {
            await page.evaluate(require('../../../__tests__/game-arena/offerPixels.cjs'), 1)
            const range = await page.evaluate(async i => {
                const guests = scene.preparation.recruits.guests
                const mark = j => guests.get(`offer-${i}-${j}`).highlight
                const samples = []
                const start = performance.now()
                do {
                    await new Promise(resolve => scene.game.events.once('postrender', () => resolve()))
                    if (mark(0).base.visible || !mark(1).base.visible || !mark(2).base.visible || !mark(3).base.visible ||
                        !mark(3).light.visible || mark(1).light.visible || mark(2).light.visible) throw Error('Unexpected highlight')
                    samples.push(mark(3).light.alpha)
                } while (performance.now() - start < 1800 || samples.length < 12)
                return [Math.min(...samples), Math.max(...samples)]
            },i)
            console.log('pulse', range)
            assert.ok(range[0] > 0 && range[1] - range[0] > 0.4)
        }
        await shot(before?'antes':theme)
        console.log(theme,width,height)
        if (!before && !i) {
            await page.evaluate(()=>scene.changePlayerGold(0))
            await ready()
            await shot('sem-ouro')
            await page.evaluate(()=>scene.preparation.store.closeStore())
            await ready()
            await page.evaluate(()=>scene.preparation.store.openStore())
            await ready()
            await page.waitForTimeout(1000)
            assert.ok(await page.evaluate(()=>scene.playerTeam.bench.sell('one')))
            await page.waitForTimeout(1200)
        }
    }
    await context.close()
    if (page.video()) await page.video().saveAs(path.join(__dirname,'loja.webm'))
    assert.deepEqual(errors,[])
}
async function run() {
    const browser = await chromium.launch({args:['--enable-unsafe-swiftshader']})
    try {
        await capture(browser,false)
        if (!before) await capture(browser,true)
    } finally { await browser.close() }
}
run().catch(e=>{console.error(e);process.exitCode=1})
