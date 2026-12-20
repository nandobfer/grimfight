// PREVIEW_URL points to pnpm dev-nolog. Run with pnpm exec node --test on this file.
const assert = require('node:assert/strict')
const { test } = require('node:test')
const { chromium } = require('playwright-core')

test('rerolled anvil keeps its cards and delivers the selected artifact once', async t => {
    const browser = await chromium.launch()
    t.after(() => browser.close())
    const page = await browser.newPage({ hasTouch: true, viewport: { width: 1400, height: 850 } })
    page.on('pageerror', e => console.error(e.message))
    async function launch(fresh) {
        await page.goto(process.env.PREVIEW_URL ?? 'http://localhost:8080')
        await page.evaluate(async () => {
            const { EventBus } = await import('/src/game/tools/EventBus.ts')
            EventBus.once('game-ready', scene => {
                window.scene = scene
                EventBus.once('inventory-deposit', ({ item }) => {
                    const image = scene.inventoryBag.flying.get(item)?.image
                    window.deposit = { key: item.key, visible: image?.visible, moved: false }
                    if (image) {
                        const { x, y } = image
                        const track = () => {
                            if (!image.active) return
                            if (image.x !== x || image.y !== y) window.deposit.moved = true
                            else requestAnimationFrame(track)
                        }
                        requestAnimationFrame(track)
                    }
                })
            })
        })
        for (const name of fresh ? ['Jogar', 'Torre Infinita', 'Masmorra'] : ['Continuar']) {
            await page.getByRole('button', { name }).click()
        }
        await page.waitForFunction(() => !!window.scene, null, { timeout: 60000 })
    }
    await launch(true)
    await page.evaluate(async () => {
        const { AugmentsRegistry } = await import('/src/game/systems/Augment/AugmentsRegistry.ts')
        const { AnvilAugment } = await import('/src/game/systems/Augment/AnvilAugment.ts')
        const { AUGMENT_OFFER_FLOOR_INTERVAL } = await import('/src/game/systems/Run/RunProgression.ts')
        AugmentsRegistry.randomList = () => ['colossus', 'attacker', 'critical'].map(k => AugmentsRegistry.create(k))
        AugmentsRegistry.random = () => new AnvilAugment('artifact')
        window.scene.floor = AUGMENT_OFFER_FLOOR_INTERVAL
        window.scene.handleAugmentsFloor()
    })
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: '', exact: true }).first().click()
    await dialog.getByRole('button', { name: /^anvil\b/i }).click()
    const cards = dialog.getByRole('button')
    async function readCards() {
        await cards.nth(4).waitFor()
        const labels = await cards.allTextContents()
        assert.equal(new Set(labels).size, 5)
        return labels
    }
    const labels = await readCards()
    await page.mouse.click(5, 5)
    await dialog.waitFor({ state: 'hidden' })
    await page.getByRole('button', { name: 'Choose an item!' }).click()
    assert.deepEqual(await readCards(), labels)
    await launch(false)
    assert.deepEqual(await readCards(), labels)
    const key = await page.evaluate(() => window.scene.runProgression.nextItemChoice.keys[2])
    await cards.nth(2).click()
    await dialog.waitFor({ state: 'hidden' })
    await page.waitForFunction(() => !window.scene.inventoryBag.flying.size)
    assert.deepEqual(await page.evaluate(() => window.deposit), { key, visible: true, moved: true })
    await page.evaluate(() => window.scene.inventoryBag.open())
    assert.deepEqual(await page.evaluate(() => window.scene.inventory.snapshot().artifact.filter(i => i.sprite.visible).map(i => i.key)), [key])
    await launch(false)
    assert.deepEqual(await page.evaluate(() => window.scene.inventory.serialize()), [key])
    assert.equal(await page.evaluate(() => window.scene.hasItemChoice()), false)
})
