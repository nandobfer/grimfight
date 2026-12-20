// PREVIEW_URL=http://127.0.0.1:5187 pnpm exec node --test __tests__/preview/FxPreview.browser.test.cjs
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { chromium } = require('playwright-core')

async function openFx(t, id) {
    const browser = await chromium.launch({ args: ['--disable-webgl'] })
    t.after(() => browser.close())
    const page = await browser.newPage()
    const path = `/assets/particles/rig/${id}`
    const loaded = new Set()
    page.on('response', response => {
        if (response.ok()) loaded.add(new URL(response.url()).pathname)
    })
    const atlas = require(`../../public${path}.json`)
    const frames = atlas.animations.play.map(name => {
        const { x, y, w, h } = atlas.frames[name].frame
        return [x, y, w, h].join(',')
    })
    // Observe the source rectangles Phaser actually paints, including after replay.
    await page.addInitScript(({ size, frames }) => {
        window.draws = []
        window.centers = new Set()
        const original = CanvasRenderingContext2D.prototype.drawImage
        CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
            const result = original.call(this, image, ...args)
            if (this.canvas.isConnected && image.naturalWidth === size.w && image.naturalHeight === size.h) {
                const index = frames.indexOf(args.slice(0, 4).join(','))
                if (index >= 0 && window.draws.at(-1) !== index) {
                    const { e, f } = this.getTransform()
                    window.centers.add(`${e},${f}`)
                    window.draws.push(index)
                }
            }
            return result
        }
    }, { size: atlas.meta.size, frames })
    await page.goto(`${process.env.PREVIEW_URL ?? 'http://localhost:8080'}/preview/fx-${id}`)
    await page.locator('canvas').waitFor()
    const last = frames.length - 1
    const finish = () => page.waitForFunction(last => window.draws.includes(last), last, { timeout: 10000 })
    await finish()
    for (const ext of ['png', 'json']) assert.ok(loaded.has(`${path}.${ext}`), `missing ${path}.${ext}`)
    return { page, last, finish, clip: atlas.clips.play }
}

test('renders every smoke variant in its own cell', async t => {
    const { page, last } = await openFx(t, 'threshold-smoke')
    assert.equal(await page.evaluate(() => window.centers.size), last + 1)
    assert.deepEqual(await page.evaluate(n => window.draws.slice(0, n), last + 1), Array.from({ length: last + 1 }, (_, i) => i))
})

test('explosion finishes once and clicking the canvas replays the clip', async t => {
    const { page, last, finish, clip } = await openFx(t, 'explosion')
    assert.equal(clip.loop, false)
    await page.waitForTimeout(clip.duration)
    const first = await page.evaluate(() => window.draws.splice(0))
    assert.equal(first.at(-1), last)
    assert.ok(first.length > 2 && first.every((frame, i) => !i || frame > first[i - 1]))
    await page.locator('canvas').click()
    await page.waitForFunction(last => window.draws.some(i => i < last), last, { timeout: 5000 })
    await page.evaluate(last => { if (window.draws[0] === last) window.draws.shift() }, last)
    await finish()
    assert.ok(await page.evaluate(() => window.draws.length > 2))
})
