// Run against pnpm dev-nolog with PREVIEW_URL set to the local server.
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')
const shots = process.env.MENU_SHOTS
let browser
before(async () => { browser = await chromium.launch({args:['--enable-unsafe-swiftshader']}) })
after(async () => browser?.close())

async function open(t, width = 1280, height = 720) {
    const p = await browser.newPage({ viewport:{width,height}, hasTouch:true })
    const errors = []
    p.on('pageerror', e => { errors.push(e.message); t.diagnostic(e.stack) })
    t.after(async () => { await p.close(); assert.deepEqual(errors, []) })
    await p.route('https://fonts.googleapis.com/**', route => route.abort())
    await p.goto(process.env.PREVIEW_URL ?? 'http://localhost:8080',{waitUntil:'domcontentloaded'})
    return p
}
const shot = async (p,id) => { if (shots) await p.screenshot({path:`${shots}/${id}.jpg`,quality:85}) }

test('a run saved before the renaming continues with every unit and item and shows the new names', async t => {
    const p = await open(t)
    await p.evaluate(() => {
        const unit = (id,name,level,items=[]) => ({id,name,level,boardX:0,boardY:0,abilityDescription:'texto salvo antes da troca',baseCritDamageMultiplier:1.5,items})
        localStorage.clear()
        localStorage.progress = JSON.stringify({floor:6,playerGold:40,playerLives:6,availableItems:['rabadon','bluebuff','ludenstempest'],
            configuration:{mode:'infinite-tower',arenaSizeId:'classic',appearance:{theme:'frozen-cathedral',seed:42}}})
        localStorage.characters = JSON.stringify([unit('a','megumin',2,['guinsoo','titanichydra']),unit('b','statikk',1,['redbuff'])])
        // benched units keep no items: theirs already went back to the backpack
        localStorage.bench = JSON.stringify([unit('c','chichi',2)])
        localStorage.store = JSON.stringify([{character:unit('d','jadis',1),cost:1,sold:false}])
    })
    await p.reload({waitUntil:'domcontentloaded'})
    await p.evaluate(async () => {
        const {EventBus} = await import('/src/game/tools/EventBus.ts')
        EventBus.once('game-ready', game => { window.scene = game })
    })
    await p.getByRole('button',{name:'Continuar'}).click()
    await p.waitForFunction(() => window.scene?.canPrepare(),null,{timeout:60000})
    const state = await p.evaluate(async () => {
        const {characterDisplayName} = await import('/src/game/creature/CharacterDisplayName.ts')
        const {ItemRegistry} = await import('/src/game/systems/Items/ItemRegistry.ts')
        const board = scene.playerTeam.getChildren().map(c => [c.name,[...c.items].map(i => i.key).sort(),characterDisplayName(c.name),[...c.items].map(i => i.name).sort()])
        const texts = scene.children.list.flatMap(function walk(o) { return [...(o.type === 'Text' ? [o.text] : []),...(o.list ?? []).flatMap(walk)] })
        return {
            board: board.sort(),
            bench: scene.playerTeam.bench.characters.map(c => [c.name,c.items]),
            store: scene.playerTeam.store.items.map(o => o.character.name),
            bag: [...scene.inventory].map(i => i.key).sort(),
            bagNames: [...scene.inventory].map(i => i.name).sort(),
            cards: texts.filter(text => /^(Titi|Jadia) · \d$/.test(text)).sort(),
            ability: ItemRegistry.describe('guinsoo').name,
            statik: scene.playerTeam.getChildren().find(c => c.name === 'statikk').abilityName,
        }
    })
    assert.deepEqual(state.board,[
        ['megumin',['guinsoo','titanichydra'],'Megamin',["Colossal Hydra","Gnu's Rage Blade"]],
        ['statikk',['redbuff'],'Statik',['Crimson Brand']],
    ])
    assert.deepEqual(state.bench,[['chichi',[]]])
    assert.deepEqual(state.store,['jadis'])
    assert.deepEqual(state.bag,['bluebuff','ludenstempest','rabadon'])
    assert.deepEqual(state.bagNames,["Archmage's Death Cap",'Azure Brand','Echo Tempest'])
    assert.deepEqual(state.cards,['Jadia · 1','Titi · 2'])
    assert.equal(state.statik,"Gnu's Rage")
    await shot(p,'nomes-retomada')
})

for (const [width,height] of [[1280,720],[360,640]]) test(`the credits window opens from the main menu, scrolls and closes (${width}x${height})`, async t => {
    const p = await open(t,width,height)
    const credits = p.getByRole('button',{name:'Créditos',exact:true})
    const dialog = p.getByRole('dialog',{name:'Créditos'})
    await credits.click()
    await dialog.waitFor()
    await dialog.getByText('Fernando Burgos - nandoburgos.dev').waitFor()
    await dialog.getByText(/inteligência artificial/).waitFor()
    const summary = dialog.getByText('hoist-non-react-statics (BSD-3-Clause)')
    // the license titles use the width of the window instead of wrapping letter by letter
    const box = await summary.boundingBox()
    assert.ok(box.height < 48, `license title is ${box.height}px tall`)
    await summary.click()
    await dialog.getByText(/Neither the name of Yahoo! Inc\. nor the names of YUI's contributors/).waitFor()
    const layout = await dialog.evaluate(d => {
        // the dialog role sits on the MUI paper itself
        const paper = d.getBoundingClientRect()
        const content = d.querySelector('.MuiDialogContent-root')
        return {inside: paper.top >= 0 && paper.left >= 0 && paper.bottom <= innerHeight && paper.right <= innerWidth,
            scrolls: content.scrollHeight > content.clientHeight, overflow: getComputedStyle(content).overflowY}
    })
    assert.deepEqual(layout,{inside:true,scrolls:true,overflow:'auto'})
    await shot(p,`creditos-${width}`)
    await p.getByRole('button',{name:'Fechar créditos'}).click()
    await dialog.waitFor({state:'detached'})
    await credits.click()
    await dialog.waitFor()
    await p.mouse.click(2,2)
    await dialog.waitFor({state:'detached'})
    await credits.click()
    await dialog.waitFor()
    await p.keyboard.press('Escape')
    await dialog.waitFor({state:'detached'})
    await p.getByRole('button',{name:'Jogar'}).waitFor()
})
