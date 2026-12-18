// Against pnpm dev-nolog with playwright-core on NODE_PATH:
// pnpm exec node --test __tests__/game-arena/Arena.browser.test.cjs
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')

let browser
before(async () => { browser = await chromium.launch() })
after(async () => browser?.close())

async function start(t) {
    const page = await browser.newPage({ hasTouch: true, viewport: { width: 1280, height: 720 } })
    page.on('pageerror', error => t.diagnostic(error.stack))
    t.after(() => page.close())
    await page.goto(process.env.PREVIEW_URL ?? 'http://localhost:8080')
    await page.evaluate(async () => {
        const { EventBus } = await import('/src/game/tools/EventBus.ts')
        const { arenas } = await import('/src/game/systems/Arena/ArenaPresets.ts')
        EventBus.on('game-ready', scene => { window.scene = scene })
        window.switchArena = (index, demo = false) => new Promise(resolve => {
            EventBus.once('game-ready', () => resolve(true))
            scene.applyArena(arenas[index] ?? null, demo)
        })
    })
    await page.getByRole('button', { name: /Nova Masmorra/i }).click()
    await page.locator('#arena-store').waitFor()
    return page
}

for (const floor of [5, 10]) {
    test(`floor ${floor}: React remount preserves the real offer, rerolls and next random draw`, async t => {
        const page = await start(t)
        await page.evaluate(floor => {
            scene.floor = floor
            scene.handleAugmentsFloor()
            scene.handleArtifactsFloor()
            window.snapshot = () => {
                const { pendingAugments, pendingItemChoiceKeys } = scene.runProgression
                const random = Phaser.Math.RND.state()
                const next = Phaser.Math.RND.frac()
                Phaser.Math.RND.state(random)
                return { random, next, items: pendingItemChoiceKeys, augments: pendingAugments?.offers.map(a => a.name), used: pendingAugments?.rerolled }
            }
        }, floor)
        const dialog = page.getByRole('dialog')
        const rerolls = dialog.getByRole('button', { name: '', exact: true })
        await dialog.waitFor()
        if (floor === 5) await rerolls.first().click()
        const displayed = await dialog.innerText()
        await page.keyboard.press('Escape')
        await dialog.waitFor({ state: 'hidden' })
        const original = await page.evaluate(() => snapshot())
        await page.evaluate(() => switchArena(1))
        await dialog.waitFor()
        if (floor === 5) await rerolls.nth(1).click()
        await page.keyboard.press('Escape')
        await dialog.waitFor({ state: 'hidden' })
        await page.evaluate(() => switchArena(-1))
        await dialog.waitFor()
        assert.deepEqual(await page.evaluate(() => snapshot()), original)
        assert.equal(await dialog.innerText(), displayed)
        if (floor === 5) {
            assert.deepEqual(original.used, [0])
            assert.ok(await rerolls.first().isDisabled())
            assert.ok(await rerolls.nth(1).isEnabled())
        } else assert.ok(original.items.length > 0)
    })
}

test('9×8: select and swap occupied edge cells with the store open after resize', async t => {
    const page = await start(t)
    await page.evaluate(() => switchArena(2, true))
    await page.waitForFunction(() => scene.grid.cols === 9 && scene.camera.scrollY > 0)
    await page.evaluate(() => {
        const team = scene.playerTeam
        window.units = team.getChildren().slice(0, 2)
        window.cells = [{ col: 0, row: 4 }, { col: 8, row: 7 }]
        units.forEach((unit, i) => team.placeAt(unit, scene.grid.cellToCenter(cells[i].col, cells[i].row)))
        window.positions = () => units.map(u => scene.grid.worldToCell(u.boardX, u.boardY))
    })
    for (const viewport of [{ width: 1280, height: 720 }, { width: 844, height: 390 }]) {
        await page.setViewportSize(viewport)
        await page.waitForFunction(() => {
            const canvas = scene.game.canvas.getBoundingClientRect()
            const store = document.getElementById('arena-store').getBoundingClientRect()
            const camera = scene.camera
            const bottom = scene.grid.worldToReact(scene.arena.x, scene.arena.y + scene.arena.height / 2)
            return Math.abs(canvas.height - innerHeight) < 2 && camera.zoom < 1 && camera.scrollY > 0 &&
                Math.abs(bottom.y - store.top - 24 * canvas.height / camera.height) < 2
        })
        await page.evaluate(() => new Promise(resolve => scene.events.once('postupdate', () => resolve(true))))
        const [from, to] = await page.evaluate(() => units.map((u, i) => scene.grid.worldToReact(u.boardX, u.boardY - (i ? 0 : 8))))
        const before = await page.evaluate(() => positions())
        const expected = viewport.width === 1280 ? [{ col: 0, row: 4 }, { col: 8, row: 7 }] : [{ col: 8, row: 7 }, { col: 0, row: 4 }]
        assert.deepEqual(before, expected)
        await page.mouse.move(from.x, from.y)
        await page.mouse.down()
        await page.mouse.move(to.x, to.y, { steps: 10 })
        await page.mouse.up()
        await page.evaluate(() => new Promise(resolve => scene.events.once('postupdate', () => resolve(true))))
        assert.deepEqual(await page.evaluate(() => positions()), expected.reverse(), JSON.stringify({ viewport, from, to }))
    }
})
