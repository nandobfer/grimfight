import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium, devices } from 'playwright'

// Run before and after from the same directory with the pre-GRI-173 pair.
const [, , phase, url] = process.argv
assert.ok(['before', 'after'].includes(phase) && url)
const file = 'arena-cache-results.json'
const before = phase === 'before'
const results = before ? {} : JSON.parse(readFileSync(file, 'utf8'))
const cases = results[phase] = []
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] })
try {
    for (const mobile of before ? [true] : [true, false]) {
        for (const stale of before ? ['both', 'none'] : ['both', 'png', 'json', 'none']) {
            const page = await browser.newPage(mobile ? devices['Pixel 7'] : { viewport: { width: 1280, height: 768 } })
            page.setDefaultTimeout(120000)
            // Capture the Phaser instance in the production bundle without adding a debug API.
            await page.addInitScript(() => Object.defineProperty(Object.prototype, 'removeCanvas', {
                configurable: true, set(value) {
                    Object.defineProperty(this, 'removeCanvas', { value, writable: true, configurable: true })
                    if (this.scene && this.anims && this.textures) {
                        window.game = this
                        delete Object.prototype.removeCanvas
                    }
                },
            }))
            const errors = [], requests = [], servedOld = []
            page.on('pageerror', e => errors.push(e.message))
            page.on('response', r => {
                const u = new URL(r.url())
                if (u.pathname.startsWith('/assets/arenas/')) requests.push([u.pathname + u.search, r.status()])
            })
            // Routing simulates legacy cache entries. Keep the clean case un-routed for real HTTP cache reuse.
            if (stale !== 'none') await page.route('**/assets/arenas/dark-dungeon.*', route => {
                const u = new URL(route.request().url())
                const ext = u.pathname.split('.').pop()
                if (u.search || (stale !== 'both' && stale !== ext)) return route.continue()
                servedOld.push(ext)
                return route.fulfill({ path: `dark-dungeon.${ext}` })
            })
            await page.goto(url, { waitUntil: 'domcontentloaded' })
            const button = page.getByRole('button', { name: 'Nova Masmorra' })
            if (mobile) await button.tap()
            else await button.click()
            const broken = before && stale === 'both'
            await button.waitFor({ state: 'hidden', timeout: 90000 })
            if (!broken) await page.locator('#arena-store').waitFor()
            const state = await page.evaluate(async () => {
                const c = document.querySelector('canvas'), d = document.createElement('canvas')
                d.width = d.height = 48
                const ctx = d.getContext('2d'), samples = []
                for (let i = 0; i < 5; i++) {
                    await new Promise(resolve => requestAnimationFrame(resolve))
                    ctx.drawImage(c, 0, 0, 48, 48)
                    samples.push(ctx.getImageData(0, 0, 48, 48).data.filter((v, j) => j % 4 !== 3 && v > 18).length)
                }
                return { renderer: c.getContext('2d') ? 'Canvas' : 'WebGL', samples,
                    starter: !!localStorage.characters, fight: /fight/i.test(document.body.innerText) }
            })
            if (mobile && stale === 'both') await page.screenshot({ path: `arena-cache-${phase}.png` })
            const entry = { stale, ...state, servedOld, errors, requests: requests.slice().sort() }
            cases.push(entry)
            console.log(phase, stale, state, errors)
            assert.equal(state.renderer, mobile ? 'Canvas' : 'WebGL')
            assert.equal(state.samples.some(Boolean), !broken)
            assert.equal(state.starter && state.fight, !broken)
            if (broken) assert.match(errors.join(), /shop\/shop-base/)
            else assert.deepEqual(errors, [])
            if (!before) {
                assert.deepEqual(servedOld, [])
                assert.equal(requests.length, 8)
                assert.equal(new Set(requests.map(([path]) => path.split('?')[0])).size, 8)
                const versions = new Set(requests.map(([path]) => new URL(path, url).searchParams.get('v')))
                assert.equal(versions.size, 1)
                assert.ok([...versions][0] && !versions.has('dev') && requests.every(([, code]) => code === 200))
                const scene = await page.evaluate(() => {
                    const s = window.game.scene.getScene('Game')
                    return { ready: s.canPrepare(), enemies: s.enemyTeam.getLength(), starter: s.playerTeam.getChildren()[0].id }
                })
                assert.ok(scene.ready && scene.enemies && scene.starter)
                if (stale === 'none') {
                    await page.reload({ waitUntil: 'domcontentloaded' })
                    await page.getByRole('button', { name: 'Continuar' }).click()
                    await page.locator('#arena-store').waitFor({ timeout: 90000 })
                    entry.reused = await page.evaluate(() => performance.getEntriesByType('resource')
                        .filter(r => r.name.includes('/assets/arenas/') && !r.transferSize && r.decodedBodySize).length)
                    assert.equal(entry.reused, 8)
                    assert.equal(await page.evaluate(() => window.game.scene.getScene('Game').playerTeam.getChildren()[0].id), scene.starter)
                    assert.deepEqual(errors, [])
                }
                await page.getByRole('button', { name: /^fight$/i }).click()
                await page.waitForFunction(() => window.game.scene.getScene('Game').state === 'fighting')
                entry.fighting = true
                assert.deepEqual(errors, [])
            }
            writeFileSync(file, JSON.stringify(results, null, 2) + '\n')
            await page.close()
        }
    }
} finally {
    await browser.close()
}
