// Run with Playwright available through NODE_PATH, against pnpm dev-nolog.
import { createRequire } from 'node:module'
import { writeFileSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const { chromium } = createRequire(import.meta.url)('playwright')
const browser = await chromium.launch({ executablePath: process.env.GF_CHROME, args: ['--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ baseURL: process.env.GF_URL ?? 'http://127.0.0.1:7186', viewport: { width: 1600, height: 1050 } })
page.setDefaultTimeout(120000)
const out = name => new URL(name, import.meta.url)
const result = { browser: browser.version(), errors: [], preview: {}, battle: {} }
page.on('pageerror', e => { console.error(e); result.errors.push(String(e)) })
page.on('console', m => {
    if (['warning','error'].includes(m.type()) && /missing|texture|atlas|failed to process/i.test(m.text())) result.errors.push(m.text())
})
// Capture the live game as in GRI-36, without a hook in production code.
await page.addInitScript(() => {
    const games = []
    Object.defineProperty(Object.prototype, 'removeCanvas', { configurable: true, set(value) {
        Object.defineProperty(this, 'removeCanvas', { value, writable: true, configurable: true })
        if (this.scene && this.textures && this.anims) games.push(this)
    } })
    Object.defineProperty(window, 'game86', { get: () => games.findLast(g => g.canvas?.isConnected) })
    Object.defineProperty(window, 'scene86', { get: () => window.game86?.scene.getScenes(true)[0] })
})
const button = name => page.getByRole('button', { name, exact: true }).click()
const capture = async (name, canvas = true) => {
    const pixels = await (canvas ? page.locator('canvas').first() : page).screenshot()
    writeFileSync(out(`${name}.webp`), await sharp(pixels).webp({ lossless: true }).toBuffer())
    console.log(name)
}
const ready = async () => {
    await page.getByRole('button', { name: 'Open debug menu' }).waitFor({timeout: 180000})
    await page.waitForFunction(() => window.scene86?.sys.settings.key === 'Game' && window.scene86.canPrepare())
}
const start = async () => { await page.goto('/'); await button('Nova Masmorra'); await ready() }

async function preview() {
    for (const view of ['slime','pilotos']) {
        await page.goto(`/preview/creature-${view}`)
        const wait = zoom => page.waitForFunction(z => window.scene86?.children.list.some(s => s.type === 'Sprite' && s.scaleX === z && s.anims.currentAnim?.key.includes('atlas-slime-')), zoom)
        await button('1x (escala real)')
        await wait(1)
        const frames = () => page.evaluate(() => window.scene86.children.list.filter(s => s.type === 'Sprite' && s.anims.currentAnim?.key.includes('-slime-')).map(s => ({ key: s.anims.currentAnim.key, index: s.anims.currentFrame.index, texture: s.texture.key, paused: s.anims.isPaused })))
        result.preview[view] = (await frames()).length
        assert.equal(result.preview[view], view === 'slime' ? 40 : 20)
        if (view === 'pilotos') {
            const pixels = await page.evaluate(async () => {
                const scene = window.scene86
                const target = scene.children.list.find(s => s.type === 'Sprite' && s.texture.key.endsWith('atlas-slime'))
                scene.cameras.main.setScroll(target.x - 480, 0)
                return new Promise(resolve => window.game86.events.once('postrender', () => resolve(window.game86.canvas.toDataURL())))
            })
            writeFileSync(out('preview-pilotos.webp'), await sharp(Buffer.from(pixels.split(',')[1], 'base64')).extract({left:0, top:0, width:960, height:1040}).webp({lossless:true}).toBuffer())
            continue
        }
        await button('Alinhar no início')
        await capture('preview-slime-1x')
        await button('2x'); await wait(2)
        await button('Alinhar no início')
        for (let i = 0; i < 6; i++) await button('Próximo quadro')
        await button('Quadro anterior')
        assert.ok((await frames()).filter(s => s.key.includes('casting')).every(s => s.index === 6 && s.paused))
        await capture('preview-slime-casting')
        await button('Ir ao impacto')
        const hits = (await frames()).filter(s => s.key.includes('attacking'))
        assert.equal(hits.length, 16)
        for (const hit of hits) assert.equal(hit.index, hit.key.includes('attacking1') ? 5 : 4)
        result.preview.hits = hits
        await capture('preview-slime-impact')
    }
}

async function loads() {
    await start()
    result.load = await page.evaluate(async () => {
        const { migratedCreatureVisual } = await import('/src/game/creature/visual/migratedCreatureVisual.ts')
        const { slimeProceduralVisual } = await import('/src/game/creature/visual/SlimeProceduralVisual.ts')
        const game = window.game86
        const samples = { legacy: [], atlas: [] }
        for (let i = 0; i < 7; i++) for (const mode of ['legacy','atlas']) {
            const id = `probe-${i}-${mode}`
            const scene = game.scene.add(id, {}, true)
            scene.load.setPath('assets')
            const visual = mode === 'legacy' ? slimeProceduralVisual(id) : migratedCreatureVisual('slime', new Set())
            const fresh = url => `${url}${url.includes('?') ? '&' : '?'}probe=${i}-${Date.now()}`
            const started = performance.now()
            if (mode === 'legacy') visual.preload(scene)
            else {
                visual.preload({ load: {
                    atlas: (_, png, json) => scene.load.atlas(id, fresh(png), fresh(json)),
                    json: (_, json) => scene.load.json(`${id}-data`, fresh(json)),
                } })
                await new Promise(resolve => { scene.load.once('complete', resolve); scene.load.start() })
            }
            const ms = performance.now() - started
            const textures = game.textures.getTextureKeys().filter(k => k.startsWith(id))
            if (mode === 'legacy' ? textures.length !== 128 : textures.length !== 1 || !scene.cache.json.get(`${id}-data`)?.animations) throw Error(`Probe ${id} incomplete: ${textures}, ${scene.cache.json.exists(`${id}-data`)}`)
            samples[mode].push(+ms.toFixed(2))
            textures.forEach(k => game.textures.remove(k))
            scene.cache.json.remove(`${id}-data`)
            game.scene.remove(id)
        }
        return samples
    })
    const hash = ext => createHash('sha256').update(readFileSync(`public/assets/spritesheets/monsters/slime-rig.${ext}`)).digest('hex')
    const median = values => [...values].sort((a,b) => a-b)[3]
    result.inventory = { legacyMedianMs: median(result.load.legacy), atlasMedianMs: median(result.load.atlas), runs: 7,
        evidence: 'docs/evidence/gri-86/slime-check.json#load', measuredAt: new Date().toISOString(), atlasSha256: { png: hash('png'), json: hash('json') } }
    console.log(result.inventory)
}

async function reversal() {
    const snapshot = () => page.evaluate(() => {
        const scene = window.scene86
        return { floor: scene.floor, gold: scene.playerGold, lives: scene.playerLives, team: scene.playerTeam.getChildren().map(c => c.id), store: JSON.parse(localStorage.store).map(slot => slot?.character?.id), bench: localStorage.bench }
    })
    result.before = await snapshot()
    await button('Open debug menu')
    const toggle = page.getByLabel('slime (PROCEDURAL)', { exact: true })
    await toggle.click()
    await capture('debug-reversal', false)
    await Promise.all([page.waitForEvent('load'), button('aplicar e recarregar')])
    await button('Continuar'); await ready()
    result.after = await snapshot()
    assert.deepEqual(result.after, result.before)
}

async function combat(mode) {
    console.log('battle', mode)
    await page.evaluate(async () => {
        const { CharacterRegistry } = await import('/src/game/creature/CharacterRegistry.ts')
        const { MonsterRegistry } = await import('/src/game/creature/monsters/MonsterRegistry.ts')
        const s = window.scene86
        for (const team of [s.playerTeam, s.enemyTeam]) for (const unit of [...team.getChildren()]) team.remove(unit, true, true)
        for (const [i, name] of ['arthas','arthas','fandral'].entries()) {
            const c = CharacterRegistry.create(name, s, `probe${i}`)
            s.playerTeam.add(c); c.refreshStats(); c.body.reset(s.scale.width * (.35 + i * .15), s.scale.height * .7)
        }
        for (let i = 0; i < 6; i++) {
            const c = MonsterRegistry.create('slime', s)
            s.enemyTeam.add(c); c.refreshStats(); c.body.reset(s.scale.width * (.2 + i * .12), s.scale.height * .28)
        }
        for (const c of [...s.playerTeam.getChildren(), ...s.enemyTeam.getChildren()]) {
            c.takeDamage = () => 0
            c.gainMana = () => {}
        }
        s.requestStartRound()
    })
    await page.waitForFunction(() => window.scene86.state === 'fighting')
    result.battle[mode] = await page.evaluate(async () => {
        const s = window.scene86, game = window.game86
        const frames = []
        let start
        const pre = () => start = performance.now()
        const post = () => {
            if (s.state !== 'fighting' || s.enemyTeam.countActive() !== 6 || s.playerTeam.countActive() !== 3) throw Error('Roster changed')
            frames.push(performance.now() - start)
        }
        game.events.on('prestep', pre); game.events.on('postrender', post)
        await new Promise(resolve => {
            const check = () => {
                if (frames.length < 90) return
                game.events.off('postrender', check)
                resolve()
            }
            game.events.on('postrender', check)
        })
        game.events.off('prestep', pre); game.events.off('postrender', post)
        frames.sort((a,b) => a-b)
        const gl = game.renderer.gl
        return { renderer: gl ? gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL) : 'Canvas', frames: frames.length, median: frames[Math.floor(frames.length / 2)], p95: frames[Math.floor(frames.length * .95)] }
    })
    console.log(result.battle[mode])
    assert.ok(result.battle[mode].frames >= 60)
    await page.evaluate(async () => {
        const { MonsterRegistry } = await import('/src/game/creature/monsters/MonsterRegistry.ts')
        const s = window.scene86
        for (const [i,name] of ['zombie','armored_skeleton'].entries()) {
            const c = MonsterRegistry.create(name,s); s.enemyTeam.add(c); c.reset(); c.body.reset(s.scale.width * (.3 + i * .4), s.scale.height * .34)
        }
        const boss = MonsterRegistry.create('slime', s)
        s.enemyTeam.add(boss)
        boss.makeBoss(boss.calculateCR() * 15); boss.reset(); boss.body.reset(s.scale.width * .5, s.scale.height * .32)
        boss.gainMana = () => {}
        boss.takeDamage = () => 0
        boss.moveLocked = true
        boss.attackLocked = true
        window.boss86 = boss
    })
    await capture(`combat-${mode}`)
    if (mode === 'atlas') await capture('slime-boss')
    const resources = () => page.evaluate(() => ({ textures: window.game86.textures.getTextureKeys().filter(k => k.startsWith('slime')).length, animations: Object.keys(window.game86.anims.anims.entries).filter(k => k.startsWith('slime-')).length }))
    const before = await resources()
    assert.deepEqual(before, { textures: mode === 'atlas' ? 1 : 128, animations: 20 })
    await page.evaluate(() => window.boss86.startCastingAbility())
    await page.waitForFunction(() => window.boss86.bloom?.anims.currentFrame.index >= 2, null, { timeout: 30000 })
    await capture(mode === 'atlas' ? 'slime-growth' : 'legacy-growth')
    await page.waitForFunction(() => !window.boss86.isSplitting)
    await page.evaluate(() => window.boss86.startCastingAbility())
    await capture(mode === 'atlas' ? 'slime-split' : 'legacy-split')
    const after = await resources()
    assert.deepEqual(before, after)
    const clones = await page.evaluate(() => window.scene86.enemyTeam.getChildren().filter(c => c.isClone).length)
    assert.ok(clones >= 2)
    Object.assign(result.battle[mode], { before, after, clones })
}

try {
    await preview()
    await loads()
    await reversal()
    await combat('legacy')
    await page.evaluate(() => localStorage.clear())
    await start()
    await combat('atlas')
    assert.deepEqual(result.errors, [])
} finally {
    writeFileSync(out('slime-check.json'), JSON.stringify(result, null, 2) + '\n')
    await browser.close()
}
