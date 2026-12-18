// Run inside the Playwright container (README). All probes are browser-local.
import { createRequire } from 'node:module'
import { writeFileSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const name = 'skeleton_drainer'
const out = file => new URL(file, import.meta.url)
const { chromium } = createRequire(import.meta.url)('playwright')
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ baseURL: process.env.GF_URL || 'http://127.0.0.1:7143', viewport: { width: 1600, height: 1050 } })
page.setDefaultTimeout(180000)
const result = { browser: browser.version(), errors: [] }
page.on('pageerror', e => { console.error(e); result.errors.push(String(e)) })
page.on('console', m => {
    if (['warning','error'].includes(m.type()) && /missing|texture|atlas|failed to process/i.test(m.text())) result.errors.push(m.text())
})
await page.addInitScript(() => {
    const games = []
    Object.defineProperty(Object.prototype, 'removeCanvas', { configurable: true, set(value) {
        Object.defineProperty(this, 'removeCanvas', { value, writable: true, configurable: true })
        if (this.scene && this.textures && this.anims) games.push(this)
    } })
    Object.defineProperty(window, 'game43', { get: () => games.findLast(g => g.canvas?.isConnected) })
    Object.defineProperty(window, 'scene43', { get: () => window.game43?.scene.getScenes(true)[0] })
})
const button = text => page.getByRole('button', { name: text, exact: true }).click()
async function capture(file, crop) {
    const url = await page.evaluate(() => new Promise(resolve => game43.events.once('postrender', () => resolve(game43.canvas.toDataURL()))))
    const image = sharp(Buffer.from(url.split(',')[1], 'base64'))
    if (crop) image.extract(crop)
    await image.png().toFile(out(`${file}.png`).pathname)
    console.log(file)
}
async function preview() {
    for (const view of [name, 'pilotos']) {
        await page.goto(`/preview/creature-${view}`)
        const wait = zoom => page.waitForFunction(z => window.scene43?.children.list.some(s => s.type === 'Sprite' && s.scaleX === z && s.anims.currentAnim?.key.includes('atlas-skeleton_drainer-')), zoom)
        await button('1x (escala real)'); await wait(1)
        const frames = () => page.evaluate(() => scene43.children.list.filter(s => s.type === 'Sprite' && s.anims.currentAnim?.key.includes('-skeleton_drainer-')).map(s => ({ key: s.anims.currentAnim.key, index: s.anims.currentFrame.index, paused: s.anims.isPaused, frames: s.anims.currentAnim.frames.map(f => f.textureFrame) })))
        result[view] = (await frames()).length
        assert.equal(result[view], view === name ? 36 : 20)
        if (view === 'pilotos') {
            await page.evaluate(() => {
                const unit = scene43.children.list.find(s => s.type === 'Sprite' && s.texture.key.endsWith('atlas-skeleton_drainer'))
                scene43.cameras.main.setScroll(unit.x - 480, 0)
            })
            await capture('preview-pilotos', {left:0,top:0,width:960,height:1040})
            continue
        }
        await button('Alinhar no início'); await capture('preview-1x')
        await button('2x'); await wait(2); await button('Alinhar no início'); await capture('preview-2x')
        for (let i=0; i<4; i++) await button('Próximo quadro')
        await button('Quadro anterior')
        assert.ok((await frames()).filter(s => s.key.includes('attacking')).every(s => s.index === 4 && s.paused))
        await capture('preview-casting'); await button('Ir ao impacto')
        result.hits = (await frames()).filter(s => s.key.includes('attacking'))
        assert.equal(result.hits.length, 16)
        const { attacks } = JSON.parse(readFileSync(`public/assets/spritesheets/monsters/${name}-rig.json`)).meta.legacy
        for (const hit of result.hits) {
            const [, action, dir] = hit.key.match(/(attacking[12])-(up|left|down|right)/)
            const row = attacks[action]
            assert.equal(hit.index, row.impactFrame)
            if (hit.key.includes('legacy-')) {
                const start = row.startingFrame + 13 * ['up','left','down','right'].indexOf(dir)
                assert.deepEqual(hit.frames.map(Number), Array.from({length: row.usedFramesPerRow}, (_, i) => start + i))
            }
        }
        await capture('preview-impact')
    }
}

async function loads() {
    const { samples, paths, renderer } = await page.evaluate(async name => {
        const { migratedCreatureVisual } = await import('/src/game/creature/visual/migratedCreatureVisual.ts')
        const { rigAtlasPaths, rigAtlasMigration } = await import('/src/game/creature/visual/CreatureVisualMigration.ts')
        const samples = { legacy: [], atlas: [] }
        for (let i = 0; i < 7; i++) for (const mode of ['legacy','atlas']) {
            const id = `probe-${i}-${mode}`
            const scene = game43.scene.add(id, {}, true)
            scene.load.setPath('assets')
            const visual = migratedCreatureVisual(name, new Set(mode === 'legacy' ? [name] : []))
            const fresh = url => `${url}${url.includes('?') ? '&' : '?'}probe=${i}-${Date.now()}`
            const started = performance.now()
            visual.preload({ load: {
                spritesheet: (_, png, config) => scene.load.spritesheet(id, fresh(png), config),
                atlas: (_, png, json) => scene.load.atlas(id, fresh(png), fresh(json)),
                json: (_, json) => scene.load.json(`${id}-data`, fresh(json)),
            } })
            await new Promise(resolve => { scene.load.once('complete', resolve); scene.load.start() })
            samples[mode].push(+(performance.now() - started).toFixed(2))
            if (!game43.textures.exists(id) || (mode === 'atlas' && !scene.cache.json.get(`${id}-data`)?.animations)) throw Error(`Probe ${id} incomplete`)
            game43.textures.remove(id); scene.cache.json.remove(`${id}-data`); game43.scene.remove(id)
        }
        const gl = game43.renderer.gl
        const debug = gl?.getExtension('WEBGL_debug_renderer_info')
        return { samples, paths: rigAtlasPaths(rigAtlasMigration(name)), renderer: gl ? gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) : 'Canvas' }
    }, name)
    result.renderer = renderer
    const hash = path => createHash('sha256').update(readFileSync(`public/assets/${path}`)).digest('hex')
    const png = hash(paths.texturePath), json = hash(paths.atlasPath)
    result.load = ['legacy','atlas'].map(visual => ({
        creature: name, visual, samples: samples[visual], medianMs: [...samples[visual]].sort((a,b) => a-b)[3],
        files: visual === 'legacy' ? { [paths.legacyPath]: hash(paths.legacyPath) } : { [paths.texturePath]: png, [paths.atlasPath]: json },
    }))
    result.inventory = { legacyMedianMs: result.load[0].medianMs, atlasMedianMs: result.load[1].medianMs, runs: 7,
        evidence: 'docs/evidence/gri-43/check.json#load', measuredAt: new Date().toISOString(), atlasSha256: { png, json } }
    console.log(result.inventory)
}

const ready = () => page.waitForFunction(() => window.scene43?.sys.settings.key === 'Game' && scene43.canPrepare())
async function reversal() {
    const snapshot = () => page.evaluate(() => ({ floor: scene43.floor, gold: scene43.playerGold, lives: scene43.playerLives,
        team: scene43.playerTeam.getChildren().map(c => [c.id,c.level,c.boardX,c.boardY]), store: JSON.parse(localStorage.store).map(slot => slot?.character?.id), bench: localStorage.bench, items: scene43.inventory.serialize() }))
    result.before = await snapshot()
    for (const mode of ['legacy','atlas']) {
        await button('Open debug menu')
        await page.getByLabel(`${name} (LPC)`, { exact: true }).click()
        await Promise.all([page.waitForEvent('load'), button('aplicar e recarregar')])
        await button('Continuar'); await ready()
        assert.deepEqual(await snapshot(), result.before)
        result[mode] = await page.evaluate(async name => {
            const { MonsterRegistry } = await import('/src/game/creature/monsters/MonsterRegistry.ts')
            const m = MonsterRegistry.create(name, scene43)
            scene43.enemyTeam.add(m); m.refreshStats(); m.body.reset(scene43.scale.width * .5, scene43.scale.height * .4)
            return { page: m.texture.source[0].width, attack: m.getAttackingAnimation(), skeleton: scene43.textures.get('skeleton').source[0].width }
        }, name)
        assert.equal(result[mode].attack, mode === 'legacy' ? 'attacking' : 'attacking1')
        await capture(`${mode}-revert`)
    }
    assert.equal(result.legacy.page, 832)
    assert.equal(result.legacy.skeleton, result.atlas.skeleton)
}

async function battle() {
    result.battle = await page.evaluate(async name => {
        const { CharacterRegistry } = await import('/src/game/creature/CharacterRegistry.ts')
        const { MonsterRegistry } = await import('/src/game/creature/monsters/MonsterRegistry.ts')
        const s = scene43
        for (const team of [s.playerTeam, s.enemyTeam]) for (const unit of [...team.getChildren()]) team.remove(unit, true, true)
        const resources = () => ({ textures: s.textures.getTextureKeys().filter(k => k.startsWith(name)), animations: s.anims.anims.keys().filter(k => k.startsWith(`${name}-`)).length })
        const units = []
        const add = (unit, team, x, y) => {
            team.add(unit); unit.refreshStats(); unit.body.reset(s.scale.width*x,s.scale.height*y)
            unit.takeDamage = () => 0; unit.gainMana = () => {}
            units.push({ name: unit.name, texture: unit.texture.key, origin: [unit.originX,unit.originY], size: [unit.width,unit.height], body: [unit.body.width,unit.body.height], scale: unit.baseScale })
        }
        for (const [i,key] of ['zairon','iago','dranho'].entries()) add(CharacterRegistry.create(key,s,`g43-${key}`),s.playerTeam,.28+i*.22,.72)
        let before
        for (const [i,key] of ['skeleton_necromancer',name,'zombie',name,'skeleton','armored_skeleton'].entries()) {
            const m = MonsterRegistry.create(key,s)
            if (i === 3) m.makeBoss(m.challengeRating * 4)
            add(m,s.enemyTeam,.2+i*.12,.26)
            if (i === 1) before = resources()
        }
        s.requestStartRound()
        return { units, before, after: resources() }
    }, name)
    assert.deepEqual(result.battle.before, result.battle.after)
    assert.equal(result.battle.before.animations,20)
    await page.waitForFunction(() => scene43.state === 'fighting')
    await capture('combat')
    await page.evaluate(name => {
        for (const unit of scene43.enemyTeam.getChildren().filter(c => c.name === name)) {
            unit.target = scene43.playerTeam.getChildren()[0]
            unit.startCastingAbility()
        }
    }, name)
    await page.waitForFunction(name => scene43.enemyTeam.getChildren().filter(c => c.name === name).every(c => c.anims.currentAnim.key.includes('-casting-')), name)
    await capture('combat-life-drain')
    result.channels = await page.evaluate(name => scene43.enemyTeam.getChildren().filter(c => c.name === name).map(c => ({ key:c.anims.currentAnim.key, frame:c.anims.currentFrame.index, locked:c.moveLocked, velocity:[c.body.velocity.x,c.body.velocity.y], depth:c.depth, scale:c.scale })),name)
    for (const c of result.channels) { assert.ok(c.locked); assert.deepEqual(c.velocity,[0,0]) }
    await capture('boss')
    // Advance only the remaining simulated lifetime, independent of software WebGL throughput.
    result.released = await page.evaluate(name => {
        const units = scene43.enemyTeam.getChildren().filter(c => c.name === name)
        for (const target of scene43.playerTeam.getChildren()) {
            for (const effect of [...target.statusEffects]) {
                if (units.includes(effect.user)) effect.update(effect.duration)
            }
        }
        scene43.setManualGameSpeed(8)
        return units.map(c => !c.casting && !c.moveLocked && !c.attackLocked && !c.manaLocked)
    }, name)
    assert.deepEqual(result.released, [true, true])
    for (const key of ['zairon','skeleton_necromancer']) {
        result.battle[key] = await page.evaluate(async ({ key, name }) => {
            const { RNG } = await import('/src/game/tools/RNG.ts')
            const s = scene43
            const master = [...s.playerTeam.getChildren(), ...s.enemyTeam.getChildren()].find(c => c.name === key)
            master.target = (key === 'zairon' ? s.enemyTeam : s.playerTeam).getChildren()[0]
            const pick = RNG.weightedPick
            RNG.weightedPick = () => name
            try { master.castAbility() } finally { RNG.weightedPick = pick }
            const m = master.team.minions.getChildren().at(-1)
            return { texture: m.texture.key, tint: m.tintTopLeft, animations: s.anims.anims.keys().filter(k => k.startsWith(`${name}-`)).length }
        }, {key, name})
        assert.equal(result.battle[key].texture,name)
        assert.equal(result.battle[key].animations,20)
        if (key === 'zairon') assert.equal(result.battle[key].tint,0x6645aa)
        await page.waitForFunction(() => !scene43.children.list.some(c => c.active && c.texture?.key === 'magic_circle2'))
        await capture(key === 'zairon' ? 'summon-zairon' : 'summon-necromancer')
    }
}

try {
    await page.goto('/'); await button('Nova Masmorra'); await ready()
    if (process.env.REUSE_LOAD) {
        const previous = JSON.parse(readFileSync(out('check.json')))
        assert.equal(previous.browser, result.browser)
        for (const row of previous.load) for (const [path, hash] of Object.entries(row.files)) {
            assert.equal(createHash('sha256').update(readFileSync(`public/assets/${path}`)).digest('hex'), hash)
        }
        Object.assign(result, { load: previous.load, renderer: previous.renderer, inventory: previous.inventory })
    } else await loads()
    await reversal(); await battle(); await preview()
    assert.deepEqual(result.errors, [])
    writeFileSync(out('check.json'), JSON.stringify(result,null,2) + '\n')
} finally {
    await browser.close()
}
