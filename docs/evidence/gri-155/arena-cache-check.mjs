import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const { chromium, devices } = createRequire(import.meta.url)('playwright-core')

// Run before and after from the same directory with the pre-GRI-173 pair.
const [, , phase, url] = process.argv
assert.ok(['before', 'after', 'compare'].includes(phase) && url)
const file = 'arena-cache-results.json'
const before = phase === 'before'
const results = before ? {} : JSON.parse(readFileSync(file, 'utf8'))
const cases = (results[phase] = [])
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] })
try {
  for (const mobile of phase !== 'after' ? [true] : [true, false]) {
    for (const stale of before
      ? ['none', 'both']
      : phase === 'compare'
        ? ['none']
        : ['both', 'png', 'json', 'necropolis', 'none']) {
      const page = await browser.newPage(mobile ? devices['Pixel 7'] : { viewport: { width: 1280, height: 768 } })
      page.setDefaultTimeout(120000)
      const errors = [],
        requests = [],
        servedOld = [],
        failures = []
      page.on('pageerror', (e) => errors.push(e.message))
      page.on('response', (r) => {
        const u = new URL(r.url())
        if (r.status() >= 400) failures.push([u.pathname, r.status()])
        if (u.pathname.startsWith('/assets/arenas/')) requests.push([u.pathname + u.search, r.status()])
      })
      // Routing simulates legacy cache entries. Keep the clean case un-routed for real HTTP cache reuse.
      const theme = stale === 'necropolis' ? 'necropolis' : 'dark-dungeon'
      if (stale !== 'none')
        await page.route(`**/assets/arenas/${theme}.*`, (route) => {
          const u = new URL(route.request().url())
          const ext = u.pathname.split('.').pop()
          if (u.search || !['both', 'necropolis', ext].includes(stale)) return route.continue()
          servedOld.push(ext)
          return route.fulfill({ path: `${theme}.${ext}` })
        })
      await page.goto(url, { waitUntil: 'domcontentloaded' })
      const button = page.getByRole('button', { name: 'Nova Masmorra' })
      if (mobile) await button.tap()
      else await button.click()
      const broken = before && stale === 'both'
      await button.waitFor({ state: 'hidden', timeout: 90000 })
      if (!broken) await page.locator('#arena-store').waitFor({ timeout: 30000 })
      const state = await page.evaluate(async () => {
        const c = document.querySelector('canvas'),
          d = document.createElement('canvas')
        d.width = d.height = 48
        const ctx = d.getContext('2d'),
          samples = []
        for (let i = 0; i < 5; i++) {
          await new Promise((resolve) => requestAnimationFrame(resolve))
          ctx.drawImage(c, 0, 0, 48, 48)
          samples.push(ctx.getImageData(0, 0, 48, 48).data.filter((v, j) => j % 4 !== 3 && v > 18).length)
        }
        return {
          renderer: c.getContext('2d') ? 'Canvas' : 'WebGL',
          samples,
          starter: !!localStorage.characters,
          fight: /fight/i.test(document.body.innerText),
        }
      })
      if (mobile && stale === 'both') await page.screenshot({ path: `arena-cache-${phase}.png` })
      const entry = { stale, ...state, servedOld, errors, failures, requests: requests.slice().sort() }
      cases.push(entry)
      console.log(phase, stale, state, errors)
      assert.equal(state.renderer, mobile ? 'Canvas' : 'WebGL')
      assert.equal(state.samples.some(Boolean), !broken)
      assert.equal(state.starter && state.fight, !broken)
      if (broken) assert.match(errors.join(), /shop\/shop-base/)
      else assert.deepEqual(errors, [])
      if (!before) {
        assert.deepEqual(servedOld, [])
        const themes = ['dark-dungeon', 'infernal-throne', 'frozen-cathedral', 'forgotten-forest', 'necropolis']
        const paths = themes.flatMap((id) => ['png', 'json'].map((ext) => `/assets/arenas/${id}.${ext}`)).sort()
        assert.deepEqual(requests.map(([path]) => new URL(path, url).pathname).sort(), paths)
        const versions = new Set(requests.map(([path]) => new URL(path, url).searchParams.get('v')))
        assert.equal(versions.size, 1)
        assert.ok([...versions][0] && !versions.has('dev') && requests.every(([, code]) => code === 200))
        if (phase === 'compare')
          assert.notEqual([...versions][0], new URL(results.after[0].requests[0][0], url).searchParams.get('v'))
        const starterId = () => page.evaluate(() => JSON.parse(localStorage.characters)[0].id)
        if (stale === 'none') {
          const id = await starterId()
          assert.ok(id)
          await page.reload({ waitUntil: 'domcontentloaded' })
          await page.getByRole('button', { name: 'Continuar' }).click()
          await page.locator('#arena-store').waitFor({ timeout: 90000 })
          entry.restored = (await starterId()) === id
          assert.ok(entry.restored)
          entry.reused = await page.evaluate(
            () =>
              performance
                .getEntriesByType('resource')
                .filter((r) => r.name.includes('/assets/arenas/') && !r.transferSize && r.decodedBodySize).length,
          )
          assert.equal(entry.reused, paths.length)
          await page.keyboard.press('Escape')
          await page.getByRole('button', { name: 'Sair', exact: true }).click({ timeout: 10000 })
          await button.click()
          await page.locator('#arena-store').waitFor()
          entry.newRun = (await starterId()) !== id
          assert.ok(entry.newRun)
          assert.deepEqual(errors, [])
        }
        if (stale === 'necropolis') {
          await page.getByLabel('Open debug menu').click({ timeout: 10000 })
          await page.locator('#arena-theme').selectOption('necropolis')
          await page.getByRole('button', { name: 'Aplicar arena' }).click()
          await page.locator('#arena-theme').waitFor({ state: 'hidden', timeout: 10000 })
          await page.screenshot({ path: `arena-cache-necropolis-${state.renderer}.png` })
        }
        const fight = page.getByRole('button', { name: /^fight$/i })
        if (mobile) await fight.tap()
        else await fight.click()
        await fight.waitFor({ state: 'hidden', timeout: 10000 })
        entry.startedCombat = true
        assert.deepEqual(errors, [])
      }
      writeFileSync(file, JSON.stringify(results, null, 2) + '\n')
      await page.close()
    }
  }
} finally {
  await browser.close()
}
