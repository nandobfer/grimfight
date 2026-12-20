// Run against pnpm dev-nolog with PREVIEW_URL and optional EVIDENCE directory.
const { chromium } = require('playwright-core')
const { test } = require('node:test')
const assert = require('node:assert/strict')

test('anvil, backpack, equipment transfer and continue preserve Arcanist', async t => {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--disable-webgl'] })
    t.after(() => browser.close())
    const page = await browser.newPage({ viewport: { width: 1400, height: 850 } })
    page.setDefaultTimeout(90000)
    page.on('pageerror', e => console.error(e.message))
    page.on('console', msg => { if (msg.type() === 'error') console.error(msg.text().slice(0, 150)) })
    const shot = async name => {
        if (process.env.EVIDENCE) await page.screenshot({ path: `${process.env.EVIDENCE}/${name}.png` })
    }
    const launch = async fresh => {
        await page.goto(process.env.PREVIEW_URL || 'http://localhost:8080')
        await page.evaluate(async () => {
            const { EventBus } = await import('/src/game/tools/EventBus.ts')
            EventBus.once('game-ready', game => { window.scene = game })
        })
        for (const name of fresh ? ['Jogar', 'Torre Infinita', 'Masmorra'] : ['Continuar']) {
            await page.getByRole('button', { name }).click()
        }
        await page.waitForFunction(() => !!window.scene, null, { timeout: 60000 })
    }
    await launch(true)
    await page.evaluate(async () => {
        const { RNG } = await import('/src/game/tools/RNG.ts')
        const { ITEM_CHOICE_FLOOR_INTERVAL } = await import('/src/game/systems/Run/RunProgression.ts')
        const base = scene.playerTeam.getChildren()[0].getDto()
        scene.loadPlayerCharacters(['freud','maximus','grok'].map(name => ({ ...base, id: name, name, level: 5, boardX: 0, boardY: 0, items: [] })))
        scene.playerTeam.saveCurrentCharacters()
        scene.floor = ITEM_CHOICE_FLOOR_INTERVAL
        const original = RNG.pick
        RNG.pick = pool => ['sinergizer', 'Arcanist'].find(name => pool.includes(name)) ?? original(pool)
        try { scene.handleArtifactsFloor() } finally { RNG.pick = original }
    })
    const title = page.getByText('Sinergizer: Arcanist', { exact: true }).first()
    await title.waitFor()
    await launch(false)
    await title.waitFor()
    await page.waitForTimeout(450)
    await shot('bigorna')
    await page.getByRole('dialog').getByRole('button').filter({ hasText: 'Sinergizer' }).click()
    assert.equal(await page.evaluate(() => [...scene.inventory][0]?.grantedTrait), 'Arcanist')
    await page.waitForFunction(() => scene.inventory.size && !scene.inventoryBag.flying.size)
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await page.waitForTimeout(500)
    await page.evaluate(() => scene.inventoryBag.open())
    const position = name => page.evaluate(name => {
        const unit = scene.playerTeam.getById(name)
        const sprite = name === 'bag' ? [...scene.inventory][0].sprite : name === 'held' ? [...scene.playerTeam.getById('maximus').items][0].sprite : unit
        const rect = scene.game.canvas.getBoundingClientRect()
        const camera = scene.cameras.main
        const origin = camera.getWorldPoint(0, 0)
        return [rect.x + (sprite.x - origin.x) * camera.zoom * rect.width / scene.scale.width,
                rect.y + (sprite.y - origin.y) * camera.zoom * rect.height / scene.scale.height]
    }, name)
    const drag = async (from, to) => {
        await page.mouse.move(...await position(from))
        await page.mouse.down()
        await page.mouse.move(...await position(to), { steps: 8 })
        await page.mouse.up()
    }
    for (const dx of [4,0,-1]) {
        const [x,y] = await position('bag')
        await page.mouse.move(x+dx, y)
        await page.waitForTimeout(200)
    }
    await title.waitFor({ timeout: 6000 })
    await shot('mochila')
    await drag('bag', 'maximus')
    await page.evaluate(() => scene.inventoryBag.close())
    await page.getByLabel('Expand traits').click()
    await page.mouse.move(...await position('held'))
    await title.waitFor({ timeout: 6000 })
    await page.waitForTimeout(300)
    await shot('equipado')
    await page.getByText('Arcanist', { exact: true }).first().hover()
    await page.waitForTimeout(450)
    await shot('integrantes')
    await drag('held', 'grok')
    const members = () => page.evaluate(() => [...scene.playerTeam.activeTraits.find(t => t.name === 'Arcanist').activeComp].sort())
    assert.deepEqual(await members(), ['freud','grok'])
    await launch(false)
    assert.deepEqual(await members(), ['freud','grok'])
    await page.getByLabel('Expand traits').click()
    await page.mouse.click(...await position('grok'))
    await page.waitForTimeout(600)
    await shot('ficha')
    const sheetTrait = page.locator('.MuiDrawer-paper').getByText('Arcanist', { exact: true })
    const portrait = page.getByRole('tooltip').locator('img[src$="/grok-rig.webp"]')
    await sheetTrait.hover()
    await portrait.waitFor({ timeout: 5000 })
    assert.equal(await portrait.count(), 1)
    await shot('ficha-integrantes')
    await page.evaluate(() => {
        const unit = scene.playerTeam.getById('grok')
        unit.requestUnequip([...unit.items][0])
    })
    assert.deepEqual(await members(), ['freud'])
    await sheetTrait.waitFor({ state: 'detached', timeout: 5000 })
    await portrait.waitFor({ state: 'detached', timeout: 5000 })
    await page.getByText('Arcanist', { exact: true }).hover()
    await page.getByRole('tooltip').locator('img[src$="/freud-rig.webp"]').waitFor({ timeout: 5000 })
    assert.equal(await portrait.count(), 0)
    await page.mouse.move(0, 0)
    await page.waitForTimeout(600)
    await shot('removido')
    await page.waitForFunction(() => !scene.inventoryBag.flying.size)
    const verifyReturn = async () => {
        await page.waitForFunction(() => !scene.inventoryBag.flying.size && scene.inventory.has(window.copy), null, { timeout: 15000 })
        assert.deepEqual(await page.evaluate(() => scene.inventory.serialize()), [{ key: 'sinergizer', trait: 'Arcanist' }])
        assert.deepEqual(await members(), ['freud'])
    }
    await page.evaluate(() => {
        window.copy = [...scene.inventory][0]
        scene.playerTeam.getById('grok').requestEquip(window.copy)
    })
    assert.deepEqual(await members(), ['freud', 'grok'])
    await page.waitForTimeout(500)
    assert.equal(await page.getByText('Arcanist', { exact: true }).count(), 2)
    assert.equal(await page.evaluate(() => scene.playerTeam.benchCharacter(scene.playerTeam.getById('grok'))), true)
    await verifyReturn()
    assert.equal(await page.evaluate(() => {
        const unit = scene.playerTeam.getById('maximus')
        unit.requestEquip(window.copy)
        return scene.playerTeam.store.sell(unit)
    }), true)
    await verifyReturn()
    await page.evaluate(() => {
        const base = scene.playerTeam.getById('freud').getDto()
        scene.loadPlayerCharacters([base, ...['pivot','second','third'].map(id => ({
            ...base, id, name:'maximus', level:1, boardX:0, boardY:0, items:[],
        }))])
        const pivot = scene.playerTeam.getById('pivot')
        pivot.requestEquip(window.copy)
        scene.playerTeam.tryMerge(pivot)
    })
    await verifyReturn()
    assert.equal(await page.evaluate(() => scene.playerTeam.getChildren().length), 2)
    assert.equal(await page.evaluate(async () => {
        const { ItemRegistry } = await import('/src/game/systems/Items/ItemRegistry.ts')
        const { supportedItems, restore } = await import('/src/game/systems/Adventure/Economy/AdventureInventory.ts')
        if (supportedItems(ItemRegistry).has('sinergizer')) return false
        try {
            restore({version:1, players:[{playerId:'one', gold:0, inventory:[], equipped:[{id:'i1',key:'sinergizer'}]}]}, ItemRegistry)
        } catch (error) { return error.message === 'Item inválido' }
        return false
    }), true)
})
