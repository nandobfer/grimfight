const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')
const path = require('node:path')
const before = !!process.env.BEFORE
const sizes = [[1280,720],[390,844],[844,390],[1920,1080],[640,360],[360,800],[640,200],[640,140],[360,670]]

async function setup(page, i) {
    const [width,height] = sizes[i]
    await page.setViewportSize({width,height})
    const theme = await page.evaluate(async i => {
        const { themes } = await import('/src/game/systems/Arena/ArenaThemeRegistry.ts')
        const { CharacterRegistry } = await import('/src/game/creature/CharacterRegistry.ts')
        const appearance = {theme:themes[i%themes.length].id,seed:42}
        const preset = presets[i%3]
        if (scene.arena.definition !== preset) await new Promise(resolve => {
            bus.once('game-ready',()=>resolve())
            scene.applyArena(i%3 ? preset : null,false,appearance)
        })
        scene.applyArenaTheme(appearance)
        const team = scene.playerTeam
        const field = team.getById('field')
        const [a,b,c,d,e] = ['frank','jadis','dracula','vania','sorita','clover','ymir'].filter(n=>!team.getChildren().some(u=>u!==field && u.name===n))
        const dto = (name,id,level=1) => CharacterRegistry.definition(name).offerDto(id,level)
        team.bench.characters = [dto(c,'reserve'),dto(d,'one'),dto(d,'two')]
        if (!field) {
            team.bench.characters.push(dto(b,'field'))
            if (!team.bench.summon('field')) throw Error('Cannot deploy')
        }
        team.bench.save()
        team.store.items = [a,b,c,d,e].map((name,j)=>{
            const character=dto(name,`offer-${i}-${j}`,j===0?2:1)
            return {character,sold:false,cost:team.store.getCost(character.level)}
        })
        scene.changePlayerGold(10)
        bus.emit('character-store',team.store.items)
        return appearance.theme
    },i)
    await page.waitForFunction(()=>!scene.preparation.motion && !scene.preparation.dirty)
    return theme
}

async function capture(browser,touch,indices,video=false,webgl=false) {
    const [width,height]=sizes[touch?5:0]
    const context=await browser.newContext({hasTouch:!webgl,viewport:{width,height},
        ...(video ? {recordVideo:{dir:'/tmp/opencode',size:{width,height}}} : {})})
    const page=await context.newPage()
    page.setDefaultTimeout(90000)
    page.on('pageerror',console.error)
    await page.goto(process.env.PREVIEW_URL || 'http://localhost:7696')
    await page.evaluate(async()=>{
        window.bus=(await import('/src/game/tools/EventBus.ts')).EventBus
        window.presets=(await import('/src/game/systems/Arena/ArenaPresets.ts')).arenas
        bus.on('game-ready',s=>window.scene=s)
    })
    for(const name of ['Jogar','Torre Infinita',/Masmorra/i]) await page.getByRole('button',{name}).click()
    await page.waitForFunction(()=>window.scene?.preparation)
    assert.equal(await page.evaluate(()=>!!scene.game.renderer.gl),webgl)
    for(const i of indices) {
        const theme=await setup(page,i)
        await page.screenshot({path:path.join(__dirname,`${before?'antes-':''}${theme}-${sizes[i].join('x')}.png`)})
        console.log(theme,sizes[i],webgl?'WebGL':'Canvas')
        if(video) await require('../../../__tests__/game-arena/offerFlow.cjs')(page,touch,true)
    }
    await context.close()
    if (video) await page.video().saveAs(path.join(__dirname,touch?'toque.webm':'mouse.webm'))
}
async function main(){
    const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
    try {
        if(before) return await capture(browser,true,[0,5,7])
        if(!process.env.SHOTS) {
            await capture(browser,true,[5],true)
            await capture(browser,false,[0],true)
        }
        if(!process.env.VIDEOS) {
            await capture(browser,true,[1,2,3,6,7,8])
            await capture(browser,false,[4],false,true)
        }
    } finally { await browser.close() }
}
if(require.main===module) main().catch(e=>{console.error(e);process.exitCode=1})
module.exports={setup}
