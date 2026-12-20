const { test } = require('node:test')
const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')

test('same team at all caps, defeat replay and boss progression via Continue', async t => {
    const browser = await chromium.launch()
    t.after(() => browser.close())
    const p = await browser.newPage({ hasTouch:true, viewport:{width:1280,height:720} })
    const errors = []
    p.on('pageerror',error => {errors.push(error.message); t.diagnostic(error.stack)})
    await p.route('https://fonts.googleapis.com/**',route=>route.abort())
    await p.goto(process.env.PREVIEW_URL ?? 'http://localhost:8080',{waitUntil:'domcontentloaded'})
    const shot = async id => {
        if (process.env.MENU_SHOTS) await p.screenshot({path:`${process.env.MENU_SHOTS}/${id}.jpg`,quality:88})
    }
    const load = async (size,floor,level) => {
        await p.evaluate(({size,floor,level})=>{
            const configuration = {mode:'infinite-tower',arenaSizeId:size,appearance:{theme:'frozen-cathedral',seed:42}}
            localStorage.progress = JSON.stringify({floor,playerGold:15,playerLives:6,configuration,claimedItemChoiceFloors:[10]})
            const names = level === 1 ? ['arthas'] : ['arthas','grok','megumin','vania']
            localStorage.characters = JSON.stringify(names.map(name=>({id:name,name,level,boardX:0,boardY:0,items:[]})))
        },{size,floor,level})
        await p.reload({waitUntil:'domcontentloaded'})
        await p.evaluate(async ()=>{
            const {EventBus} = await import('/src/game/tools/EventBus.ts')
            EventBus.once('game-ready', game=>{window.scene=game})
        })
        await p.getByRole('button',{name:'Continuar'}).click()
        await p.waitForFunction(()=>window.scene?.canPrepare(),null,{timeout:60000})
        await p.getByRole('button',{name:'Open menu'}).waitFor()
        assert.equal(await p.evaluate(()=>scene.arena.definition.id),size)
    }
    const fight = async () => {
        const point = await p.evaluate(async()=>{
            const {canvasToClient}=await import('/src/game/systems/Arena/ArenaProjection.ts')
            const [x,y]=scene.preparation.controlCenter('fight')
            return canvasToClient({x,y},scene.game.canvas.getBoundingClientRect(),scene.scale.width,scene.scale.height)
        })
        await p.touchscreen.tap(point.x,point.y)
        await p.waitForFunction(()=>scene.state==='fighting')
        await p.waitForFunction(()=>scene.canPrepare(),null,{timeout:90000})
    }
    for(const [size,cap] of [['classic',7],['expanded',9],['rectangular',12]]) {
        await load(size,14,7)
        const result = await p.evaluate(()=>{
            const cells = scene.enemyTeam.getChildren().map(c=>scene.grid.worldToCell(c.boardX,c.boardY))
            return [cells.length,new Set(cells.map(c=>JSON.stringify(c))).size,cells.every(c=>scene.arena.band(c.row,'enemy')),scene.playerTeam.getLength(),scene.max_characters_in_board]
        })
        assert.deepEqual(result,[cap,cap,true,4,10])
        await shot(`limite-${cap}`)
    }
    await load('expanded',14,1)
    const before = await p.evaluate(()=>scene.enemyTeam.getChildren().map(c=>c.name))
    await fight()
    assert.deepEqual(await p.evaluate(()=>[scene.playerLives,scene.floor,scene.enemyTeam.getChildren().map(c=>c.name)]),[5,14,before])
    await shot('derrota')
    await load('rectangular',9,16)
    for (const floor of [9,10,11]) {
        assert.deepEqual(await p.evaluate(()=>[scene.floor,scene.enemyTeam.getChildren().some(c=>c.boss),scene.encounterReplay.limit,
            JSON.parse(localStorage.progress).configuration]), [floor,floor===10,12,{mode:'infinite-tower',arenaSizeId:'rectangular',appearance:{theme:'frozen-cathedral',seed:42}}])
        await shot(`andar-${floor}`)
        if (floor!==11) await fight()
    }
    assert.deepEqual(errors,[])
})
