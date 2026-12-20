// PREVIEW_URL points to pnpm dev-nolog. Run with pnpm exec node --test on this file.
const assert = require('node:assert/strict')
const { test } = require('node:test')
const { chromium } = require('playwright-core')

async function startGame(t) {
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
    return { page, launch }
}

test('rerolled anvil keeps its cards and delivers the selected artifact once', async t => {
    const { page, launch } = await startGame(t)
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
    await dialog.getByRole('button', { name: /^Trocar melhoria: colossus$/i }).tap()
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

test('claiming the augment immediately replaces its cards with the pending floor anvil', async t => {
    const { page } = await startGame(t)
    const offers = await page.evaluate(async () => {
        const { ITEM_CHOICE_FLOOR_INTERVAL } = await import('/src/game/systems/Run/RunProgression.ts')
        const { AnvilAugment } = await import('/src/game/systems/Augment/AnvilAugment.ts')
        const { ItemRegistry } = await import('/src/game/systems/Items/ItemRegistry.ts')
        const scene = window.scene
        scene.floor = ITEM_CHOICE_FLOOR_INTERVAL
        scene.handleArtifactsFloor()
        // Simulate overlapping rewards: the normal calendar separates these floors.
        const augment = new AnvilAugment('artifact')
        scene.runProgression.offerAugments([augment])
        scene.chooseAugment(augment)
        const choices = scene.runProgression.pendingItemChoices
        const cards = offer => offer.keys.map(key => ({ key, name: ItemRegistry.describe(key).name }))
        return { augment: cards(choices.augment), floor: cards(choices.floor) }
    })
    const dialog = page.getByRole('dialog')
    const cards = dialog.getByRole('button')
    async function choose(expected, index) {
        await cards.nth(index).getByText(expected[index].name, { exact: true }).waitFor({ timeout: 5000 })
        const labels = await cards.allTextContents()
        assert.equal(labels.length, expected.length)
        expected.forEach(({ name }, i) => assert.ok(labels[i].includes(name), `Missing card ${i}: ${name}`))
        await cards.nth(index).click()
    }
    await choose(offers.augment, 2)
    const first = offers.augment[2].key
    assert.deepEqual(await page.evaluate(() => window.scene.inventory.serialize()), [first])
    assert.equal(await page.evaluate(() => window.scene.claimedItemChoiceFloors.has(window.scene.floor)), false)
    // The second card of the floor offer is a completed item, absent from the artifact cards.
    await choose(offers.floor, 1)
    await dialog.waitFor({ state: 'hidden' })
    assert.deepEqual(await page.evaluate(() => window.scene.inventory.serialize()), [first, offers.floor[1].key])
    assert.equal(await page.evaluate(() => window.scene.claimedItemChoiceFloors.has(window.scene.floor)), true)
    assert.equal(await page.evaluate(() => window.scene.hasItemChoice()), false)
})
