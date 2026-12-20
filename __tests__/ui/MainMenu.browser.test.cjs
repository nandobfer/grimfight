// Run against pnpm dev-nolog with PREVIEW_URL set to the local server.
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')
const shots = process.env.MENU_SHOTS
let browser
before(async () => { browser = await chromium.launch({args:['--enable-unsafe-swiftshader']}) })
after(async () => browser?.close())

async function open(t, width = 1280, height = 720, hasTouch = true) {
    const page = await browser.newPage({ viewport:{width,height}, hasTouch })
    const errors = []
    page.on('pageerror', e => { errors.push(e.message); t.diagnostic(e.stack) })
    t.after(async () => { await page.close(); assert.deepEqual(errors, []) })
    await page.route('https://fonts.googleapis.com/**', route => route.abort())
    await page.addInitScript(() => {
        let n = 104
        Math.random = () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296
    })
    await page.goto(process.env.PREVIEW_URL ?? 'http://localhost:8080',{waitUntil:'domcontentloaded'})
    return page
}
const button = (p,name) => p.getByRole('button',{name,exact:typeof name === 'string'})
const shot = async (p,id) => { if (shots) await p.screenshot({path:`${shots}/${id}.jpg`,quality:85}) }
async function watch(p) {
    await p.evaluate(async () => {
        const {EventBus} = await import('/src/game/tools/EventBus.ts')
        window.starts = 0
        EventBus.on('game-ready', game => { window.scene = game; window.starts++ })
    })
}
async function choose(p, size) {
    await button(p,'Jogar').click()
    await button(p,'Torre Infinita').click()
    await button(p,new RegExp(size)).click()
}
async function ready(p) {
    await p.waitForFunction(() => window.scene?.canPrepare() && scene.playerTeam.store.items.length>0,null,{timeout:60000})
    assert.equal(await p.evaluate(() => starts),1)
}

test('a rejected journal returns to the menu without announcing or overwriting the run', async t => {
    const p = await open(t)
    await watch(p)
    await choose(p,'Ampliado')
    await button(p,'Catedral Congelada').click()
    await ready(p)
    const saved = await p.evaluate(() => ({...localStorage}))
    await p.reload()
    await watch(p)
    await p.evaluate(() => {
        const write = Storage.prototype.setItem
        Storage.prototype.setItem = function (key, value) {
            if (key === 'runjournal') throw new DOMException('Storage full', 'QuotaExceededError')
            return write.call(this,key,value)
        }
    })
    await choose(p,'Retangular')
    await button(p,'Masmorra').click()
    await p.getByRole('alert').filter({hasText:'Não foi possível salvar'}).waitFor({timeout:60000})
    assert.equal(await p.evaluate(() => starts),0)
    assert.equal(await p.locator('#game-container').count(),0)
    assert.deepEqual(await p.evaluate(() => ({...localStorage})), saved)
    await button(p,'Continuar').click()
    await ready(p)
    assert.deepEqual(await p.evaluate(() => [scene.arena.definition.id, scene.appearance.theme]), ['expanded','frozen-cathedral'])
})

test('keyboard, touch, responsive cards, hero selection and navigation leave storage intact', async t => {
    const p = await open(t)
    assert.ok(await button(p,'Continuar').isDisabled())
    await button(p,'Histórico').waitFor()
    await shot(p,'menu')
    await p.evaluate(() => { localStorage.progress = '{"floor":12}'; window.dispatchEvent(new Event('storage')) })
    await button(p,'Jogar').press('Enter')
    await button(p,/Aventura/).click()
    await button(p,/Iniciar aventura/i).waitFor()
    await button(p,/Voltar/i).click()
    await shot(p,'modos')
    await button(p,'Torre Infinita').tap()
    const selected = () => p.locator('[aria-pressed=true]').innerText()
    assert.match(await selected(),/Clássico/i)
    await button(p,/Retangular/).tap()
    await button(p,'Voltar').tap()
    await button(p,'Torre Infinita').tap()
    assert.match(await selected(),/Retangular/i)
    for (const [width,height] of [[1280,720],[1920,1080],[390,844],[360,720],[360,800],[768,1024],[1024,768],[640,360],[915,412],[844,390]]) {
        await p.setViewportSize({width,height})
        const cards = p.locator('button img')
        assert.equal(await cards.count(),8)
        await cards.evaluateAll(imgs => Promise.all(imgs.map(img => img.decode())))
        assert.ok(await cards.evaluateAll(imgs => imgs.every(i => i.src.includes('rectangular.webp?v=') && i.naturalWidth && i.x>=0 && i.x+i.width <= innerWidth)))
        await shot(p,`arenas-${width}`)
        await cards.last().scrollIntoViewIfNeeded()
        await button(p,'Voltar').scrollIntoViewIfNeeded()
    }
    await button(p,'Voltar').tap()
    await button(p,'Voltar').tap()
    assert.ok(await button(p,'Continuar').isEnabled())
    await button(p,'Jogar').tap()
    await button(p,'Torre Infinita').tap()
    assert.match(await selected(),/Clássico/i)
    assert.equal(await p.locator('canvas').count(),0)
    assert.equal(await p.evaluate(() => localStorage.progress),'{"floor":12}')
})

for (const [size, label, cap] of [['classic','Clássico',7],['expanded','Ampliado',9],['rectangular','Retangular',12]]) {
    test(`all themes in ${size}, one launch per image and no debug overrides`, async t => {
        const p = await open(t)
        await button(p,'Jogar').waitFor()
        const themes = await p.evaluate(async () => (await import('/src/game/systems/Arena/ArenaThemeRegistry.ts')).themes)
        for (const theme of themes) {
            await watch(p)
            await p.evaluate(() => { localStorage.gamerecords = '[]'; localStorage.bench = '[{}]' })
            await choose(p,label)
            const image = button(p,theme.label).locator('img')
            if (theme === themes[0]) await image.evaluate(i => { i.click(); i.click() })
            else await image.tap()
            await ready(p)
            const state = await p.evaluate(() => {
                const {arena,encounterReplay,grid,appearance,playerTeam,enemyTeam,shopkeeper,tavern,inventoryBag} = scene
                const cell = c => grid.worldToCell(c.boardX,c.boardY)
                const enemies = enemyTeam.getChildren().map(cell)
                const saved = JSON.parse(localStorage.progress)
                return [arena.definition.id,appearance.theme,appearance.seed,saved.configuration,scene.hasArenaOverride,
                    encounterReplay.limit,!!encounterReplay.demo,scene.max_characters_in_board,
                    enemies.length>0 && enemies.every(c=>arena.band(c.row,'enemy')) && new Set(enemies.map(c=>JSON.stringify(c))).size===enemies.length,
                    !!arena.band(cell(playerTeam.getChildren()[0]).row,'player'),
                    [shopkeeper,tavern,inventoryBag.bag].every(o=>o.texture.key===appearance.theme),
                    JSON.parse(localStorage.characters).length, JSON.parse(localStorage.store).length>0, localStorage.bench,localStorage.gamerecords]
            })
            assert.deepEqual(state,[size,theme.id,42,{mode:'infinite-tower',arenaSizeId:size,appearance:{theme:theme.id,seed:42}},false,cap,false,4,true,true,true,1,true,'[]','[]'])
            if (size==='rectangular' || theme===themes[0]) await shot(p,`${theme.id}-${size}`)
            if (theme !== themes.at(-1)) await p.reload({waitUntil:'domcontentloaded'})
        }
    })
}

test('changing only the saved theme and visual seed keeps the encounter, equipment and next rolls', async t => {
    const p = await open(t)
    await p.addInitScript(() => { Date.now = () => 1730000000000 })
    const snapshot = async (theme,seed) => {
        await p.evaluate(({theme,seed}) => {
            localStorage.clear()
            localStorage.progress = JSON.stringify({floor:14,playerGold:15,playerLives:6,
                configuration:{mode:'infinite-tower',arenaSizeId:'expanded',appearance:{theme,seed}}})
            localStorage.characters = JSON.stringify([{id:'hero',name:'arthas',level:1,boardX:0,boardY:0,items:[]}])
        },{theme,seed})
        await p.reload({waitUntil:'domcontentloaded'})
        await p.evaluate(async () => {
            const {EventBus} = await import('/src/game/tools/EventBus.ts')
            EventBus.once('game-ready', game => {
                window.result = {
                    appearance:game.appearance,
                    enemies:game.enemyTeam.getChildren().map(c=>[c.name,c.challengeRating,c.baseScale,c.boardX,c.boardY,[...c.items].map(i=>i.key)]),
                    draws:Array.from({length:6},()=>Phaser.Math.RND.frac()),
                }
            })
        })
        await button(p,'Continuar').click()
        await p.waitForFunction(()=>window.result,null,{timeout:60000})
        const {appearance,...result} = await p.evaluate(()=>window.result)
        assert.deepEqual(appearance,{theme,seed})
        assert.equal(result.enemies.length,9)
        return result
    }
    assert.deepEqual(await snapshot('dark-dungeon',1),await snapshot('dragons-lair',123456))
})

test('continue preserves the last cell, restores after debug and upgrades legacy saves', async t => {
    const p = await open(t,390,844)
    await choose(p,'Retangular')
    await watch(p)
    await button(p,'Vazio Abissal').tap()
    await ready(p)
    const original = await p.evaluate(() => {
        const [unit] = JSON.parse(localStorage.characters)
        const {x,y} = scene.grid.cellToCenter(8,7)
        localStorage.characters = JSON.stringify([{...unit,boardX:x,boardY:y}])
        return localStorage.progress
    })
    await p.reload({waitUntil:'domcontentloaded'})
    await watch(p)
    await button(p,'Continuar').tap()
    await ready(p)
    const cell = () => p.evaluate(() => { const [c] = scene.playerTeam.getChildren(); return scene.grid.worldToCell(c.boardX,c.boardY) })
    assert.deepEqual(await cell(), {col:8,row:7})
    await shot(p,'retomada')
    await p.evaluate(async () => {
        const {arenas} = await import('/src/game/systems/Arena/ArenaPresets.ts')
        scene.applyArenaTheme({theme:'dark-dungeon',seed:9})
        scene.applyArena(null)
        if (scene.hasArenaOverride) throw Error('Visual não restaurado')
        scene.applyArena(arenas[1],true)
    })
    await p.waitForFunction(() => starts===2 && scene.arenaDebug.active)
    assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.progress).configuration),JSON.parse(original).configuration)
    await p.evaluate(() => scene.applyArena(null))
    await p.waitForFunction(() => starts===3 && !scene.hasArenaOverride)
    assert.deepEqual(await cell(), {col:8,row:7})
    await p.evaluate(() => { const progress=JSON.parse(localStorage.progress); delete progress.configuration; localStorage.progress=JSON.stringify(progress) })
    await p.reload({waitUntil:'domcontentloaded'})
    await watch(p)
    await button(p,'Continuar').tap()
    await ready(p)
    assert.deepEqual(await p.evaluate(() => [scene.arena.definition.id,scene.appearance.theme]),['classic','dark-dungeon'])
    await shot(p,'legado')
})
