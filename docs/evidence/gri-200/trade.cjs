const { chromium } = require('playwright-core')
const assert = require('node:assert/strict')

async function trade(browser, phase, url) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } })
    page.setDefaultTimeout(90000)
    await page.addInitScript(() => {
        let n = 104
        Date.now = () => 1730000000000
        Math.random = () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296
    })
    await page.goto(url)
    await page.evaluate(async () => {
        const { EventBus } = await import('/src/game/tools/EventBus.ts')
        EventBus.once('game-ready', s => window.scene = s)
    })
    for (const name of [/^Jogar$/, /Torre Infinita/, /Masmorra/i]) await page.getByRole('button', { name }).first().click()
    const shot = async name => {
        await page.waitForTimeout(500)
        await page.screenshot({ path: `${__dirname}/${phase}-${name}.png` })
    }
    const zone = async source => {
        await page.waitForFunction(source => window.scene?.preparation?.zones.some(z => z.source === source && z.figure), source, { timeout: 15000 })
        return page.evaluate(source => {
            const r = scene.preparation.zones.find(z => z.source === source && z.figure).rect
            return [r.x + r.w / 2, r.y + r.h / 2]
        }, source)
    }
    const drag = async (from, target) => {
        const to = await page.evaluate(key => Object.values(scene.grid.worldToReact(scene[key].x, scene[key].y)), target)
        await page.mouse.move(...from)
        await page.mouse.down()
        await page.mouse.move(...to, { steps: 24 })
    }
    await page.waitForFunction(() => window.scene?.preparation && scene.sys.isActive())
    await page.evaluate(() => { Date.now = () => 1730000000000 + performance.now() })
    await shot('offer')
    const first = await zone('store')
    const [gold, cost] = await page.evaluate(() => [scene.playerGold, scene.playerTeam.store.items[0].cost])
    const balance = async value => {
        assert.equal(await page.evaluate(() => scene.playerGold), value)
        assert.equal(await page.locator('#gold-coin-counter').innerText(), String(value))
    }
    await balance(gold)
    await drag(first, 'tavern')
    await page.mouse.up()
    const bench = await zone('bench')
    await shot('bought')
    await balance(gold - cost)
    await page.mouse.click(...bench)
    const row = page.locator('[data-copy]').first()
    await row.waitFor({ timeout: 5000 })
    await shot('copy')
    if (phase === 'after') {
        assert.equal(await row.getAttribute('aria-current'), 'true')
        assert.equal(await row.getByRole('heading').count(), 0)
        assert.ok((await row.ariaSnapshot()).includes(`Preço: ${cost} de ouro`))
        assert.ok(await row.evaluate(el => [...el.querySelectorAll('*')].some(child => getComputedStyle(child).backgroundImage.includes('gold-coin.png'))))
    }
    const grip = await row.locator('[data-grip]').boundingBox()
    await drag([grip.x + 12, grip.y + 18], 'shopkeeper')
    await shot('selling')
    assert.ok(await page.evaluate(() => scene.shopkeeper.coinSprite.visible))
    await page.mouse.up()
    await shot('sold')
    await balance(gold)
    assert.equal(await row.count(), 0)
    console.log(phase, gold, gold - cost, gold)
    await page.close()
}

async function main() {
    const browser = await chromium.launch({ args: ['--disable-webgl'] })
    try {
        const phase = process.argv[2]
        assert.ok(['before', 'after'].includes(phase))
        await trade(browser, phase, process.env.PREVIEW_URL ?? 'http://127.0.0.1:5190')
    } finally {
        await browser.close()
    }
}
main()
