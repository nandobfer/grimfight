import { createRequire } from 'node:module'
import { writeFileSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const name = 'armored_skeleton'
const out = file => new URL(file, import.meta.url)
const { chromium } = createRequire(import.meta.url)('playwright')
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ baseURL: process.env.GF_URL, viewport: { width: 1600, height: 1050 } })
page.setDefaultTimeout(180000)
const result = { browser: browser.version(), errors: [], preview: {} }
page.on('pageerror', e => { console.error(e); result.errors.push(String(e)) })
page.on('console', m => {
    if (['warning','error'].includes(m.type()) && /missing|texture|atlas|failed to process/i.test(m.text())) result.errors.push(m.text())
})
// Page-local Phaser hook from GRI-45. No instrumentation in the game.
await page.addInitScript(() => {
    const games = []
    Object.defineProperty(Object.prototype, 'removeCanvas', { configurable: true, set(value) {
        Object.defineProperty(this, 'removeCanvas', { value, writable: true, configurable: true })
        if (this.scene && this.textures && this.anims) games.push(this)
    } })
    Object.defineProperty(window, 'game39', { get: () => games.findLast(g => g.canvas?.isConnected) })
    Object.defineProperty(window, 'scene39', { get: () => window.game39?.scene.getScenes(true)[0] })
})
const button = text => page.getByRole('button', { name: text, exact: true }).click()
async function capture(file, crop) {
    const url = await page.evaluate(() => new Promise(resolve => window.game39.events.once('postrender', () => resolve(window.game39.canvas.toDataURL()))))
    const image = sharp(Buffer.from(url.split(',')[1], 'base64'))
    if (crop) image.extract(crop)
    writeFileSync(out(`${file}.webp`), await image.webp({ lossless: true }).toBuffer())
    console.log(file)
}
const ready = () => page.waitForFunction(() => window.scene39?.sys.settings.key === 'Game' && window.scene39.canPrepare())

async function preview(view) {
    const group = view === 'pilotos'
    const prefix = group ? 'preview-pilotos' : 'preview-armored-skeleton'
    await page.goto(`/preview/creature-${view}`)
    const wait = zoom => page.waitForFunction(z => window.scene39?.children.list.some(s => s.type === 'Sprite' && s.scaleX === z && s.anims.currentAnim?.key.includes('atlas-armored_skeleton-')), zoom)
    const frames = () => page.evaluate(() => window.scene39.children.list.filter(s => s.type === 'Sprite' && s.anims.currentAnim?.key.includes('-armored_skeleton-')).map(s => ({ key: s.anims.currentAnim.key, index: s.anims.currentFrame.index, paused: s.anims.isPaused })))
    await button('1x (escala real)'); await wait(1)
    const crop = group ? { left:0, top:0, width:960, height:1040 } : undefined
    if (group) await page.evaluate(() => {
        const scene = window.scene39
        const target = scene.children.list.find(s => s.type === 'Sprite' && s.texture.key.endsWith('atlas-armored_skeleton'))
        scene.cameras.main.setScroll(target.x - 480, 0)
    })
    await button('Alinhar no início')
    const initial = await frames()
    assert.equal(initial.length, group ? 20 : 36)
    assert.ok(initial.every(s => s.index === 1))
    assert.equal(initial.filter(s => s.key.includes('casting')).length,4)
    await capture(`${prefix}-1x`,crop)
    if (!group) {
        await button('2x'); await wait(2); await button('Alinhar no início')
        await capture(`${prefix}-2x`)
    }
    for (let i = 0; i < (group ? 1 : 4); i++) await button('Próximo quadro')
    if (!group) await button('Quadro anterior')
    assert.ok((await frames()).filter(s => s.key.includes('attacking')).every(s => s.index === (group ? 2 : 4) && s.paused))
    if (!group) await capture(`${prefix}-stepped`)
    await button('Ir ao impacto')
    const hits = (await frames()).filter(s => s.key.includes('attacking'))
    assert.equal(hits.length, group ? 8 : 16)
    assert.ok(hits.every(s => s.index === 5))
    result.preview[view] = { count: initial.length, hits }
    await capture(`${prefix}-impact`,crop)
    if (!group) {
        await button('Próximo quadro')
        const follow = (await frames()).filter(s => s.key.includes('attacking2'))
        assert.equal(follow.length, 8)
        assert.ok(follow.every(s => s.paused && s.index === 6))
        result.preview[view].follow = follow
        await capture(`${prefix}-follow`)
    }
}

async function loads() {
    const { samples, paths } = await page.evaluate(async name => {
        const { migratedCreatureVisual } = await import('/src/game/creature/visual/migratedCreatureVisual.ts')
        const { rigAtlasPaths, rigAtlasMigration } = await import('/src/game/creature/visual/CreatureVisualMigration.ts')
        const game = window.game39
        const samples = { legacy: [], atlas: [] }
        for (let i = 0; i < 7; i++) for (const mode of ['legacy','atlas']) {
            const id = `probe-${i}-${mode}`
            const scene = game.scene.add(id, {}, true)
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
            if (!game.textures.exists(id) || (mode === 'atlas' && !scene.cache.json.get(`${id}-data`)?.animations)) throw Error(`Probe ${id} incomplete`)
            samples[mode].push(+(performance.now()-started).toFixed(2))
            game.textures.remove(id); scene.cache.json.remove(`${id}-data`); game.scene.remove(id)
        }
        return { samples, paths: rigAtlasPaths(rigAtlasMigration(name)) }
    }, name)
    const hash = path => createHash('sha256').update(readFileSync(`public/assets/${path}`)).digest('hex')
    const png = hash(paths.texturePath), json = hash(paths.atlasPath)
    result.load = ['legacy','atlas'].map(visual => ({
        creature: name, visual, samples: samples[visual], medianMs: [...samples[visual]].sort((a,b) => a-b)[3],
        files: visual === 'legacy' ? { [paths.legacyPath]: hash(paths.legacyPath) } : { [paths.texturePath]: png, [paths.atlasPath]: json },
    }))
    result.inventory = { legacyMedianMs: result.load[0].medianMs, atlasMedianMs: result.load[1].medianMs, runs: 7,
        evidence: 'docs/evidence/gri-39/armored-skeleton-check.json#load', measuredAt: new Date().toISOString(), atlasSha256: { png, json } }
    console.log(result.inventory)
}

async function reversal() {
    await page.evaluate(async () => {
        const { ItemRegistry } = await import('/src/game/systems/Items/ItemRegistry.ts')
        const { CharacterRegistry } = await import('/src/game/creature/CharacterRegistry.ts')
        const s = window.scene39
        s.playerTeam.getChildren()[0].equipItem(ItemRegistry.create('sword', s))
        s.playerTeam.bench.add(CharacterRegistry.definition('iago').offerDto('gri39-bench', 1))
        s.spawnItem('tear')
        if (!s.saveRunBeforeReload()) throw Error('Could not persist reversal fixture')
    })
    const snapshot = () => page.evaluate(async () => {
        const { RUN_STORAGE_KEYS } = await import('/src/game/tools/RunStorage.ts')
        const s = window.scene39
        return {
            stored: Object.fromEntries(RUN_STORAGE_KEYS.map(key => [key, localStorage.getItem(key)])),
            hydrated: JSON.parse(JSON.stringify({
                progress: s.getProgress(), characters: s.playerTeam.getChildren().map(c => c.getDto()),
                bench: s.playerTeam.bench.characters, store: s.playerTeam.store.items,
            })),
        }
    })
    result.before = await snapshot()
    assert.equal(result.before.stored.runjournal, null)
    assert.ok(result.before.hydrated.characters[0].items.includes('sword'))
    assert.ok(result.before.hydrated.bench.some(c => c.id === 'gri39-bench'))
    assert.ok(result.before.hydrated.progress.availableItems.length && result.before.hydrated.store.length)
    for (const [key, value] of Object.entries(result.before.hydrated)) assert.deepEqual(JSON.parse(result.before.stored[key]), value)
    result.reloaded = {}
    for (const mode of ['atlas','legacy','restored']) {
        if (mode !== 'atlas') {
            await button('Open debug menu'); await page.getByLabel(`${name} (LPC)`, { exact: true }).click()
            await Promise.all([page.waitForEvent('load'), button('aplicar e recarregar')])
            await button('Continuar'); await ready()
            result.reloaded[mode] = await snapshot()
            assert.deepEqual(result.reloaded[mode], result.before)
        }
        result[mode] = await page.evaluate(async name => {
            const { MonsterRegistry } = await import('/src/game/creature/monsters/MonsterRegistry.ts')
            const s = window.scene39, m = MonsterRegistry.create(name, s)
            s.enemyTeam.add(m); m.refreshStats(); m.body.reset(s.scale.width * .5, s.scale.height * .4)
            return { page: m.texture.source[0].width, casting: s.anims.exists(`${name}-casting-down`), skeleton: s.textures.get('skeleton').source[0].width,
                origin: [m.originX, m.originY], size: [m.width, m.height], body: [m.body.width, m.body.height], offset: [m.body.offset.x, m.body.offset.y] }
        }, name)
        assert.equal(result[mode].casting,mode !== 'legacy')
        await capture(`reversal-${mode}`)
    }
    assert.equal(result.legacy.page, 832)
    assert.equal(result.legacy.skeleton, result.atlas.skeleton)
    assert.deepEqual(result.atlas, result.restored)
}

async function sampleBattle(lpc) {
    const samples = await page.evaluate(({ name, reference, lpc }) => {
        const game = window.game39, s = window.scene39
        const units = s.enemyTeam.getChildren().filter(m => m.name === name)
        const actions = ['walking', 'attacking1', 'attacking2']
        const records = units.map(m => ({ boss: m.boss, scale: m.scale, rows: [], frames: {}, checked: 0, crossings: 0 }))
        const rowOf = m => s.grid.worldToCell(m.x, m.y)?.row
        let time = performance.now()
        game.loop.sleep()
        try {
            // Exercise both variants on each copy, independently of the random sequence of this run.
            for (const m of units) {
                let next = 0
                m.getAttackingAnimation = () => actions[1 + next++ % 2]
            }
            for (let step = 0; step < 900 && s.state === 'fighting'; step++) {
                const previous = units.map(rowOf)
                game.headlessStep(time += 1000 / 60, 1000 / 60)
                units.forEach((m, i) => {
                    const r = records[i], b = m.body, row = rowOf(m)
                    const key = m.anims.currentAnim?.key
                    const action = actions.find(a => key?.startsWith(`${name}-${a}-`))
                    if (row === undefined || !action) return
                    const geometry = [m.originX, m.originY, m.width, m.height, b.width, b.height, b.offset.x, b.offset.y]
                    const expected = [...reference.origin, ...reference.size, ...reference.body.map(n => n * r.scale), ...reference.offset]
                    if (!geometry.every((n,j) => Math.abs(n - expected[j]) < 1e-6)) throw Error(`Geometry ${i} ${key} ${geometry} vs ${expected}`)
                    if (m.depth !== row && m.depth !== previous[i]) throw Error(`Depth ${i} ${key}: ${m.depth}, row ${previous[i]} -> ${row}`)
                    if (previous[i] !== undefined && previous[i] !== row) r.crossings++
                    if (!r.rows.includes(row)) r.rows.push(row)
                    r.checked++
                    const frame = m.anims.currentFrame.index
                    const frames = r.frames[action] ??= {}
                    // headlessStep has finished Arcade postUpdate: the sprite and body now share this step.
                    const position = [b.position.x, b.position.y], center = [b.center.x, b.center.y]
                    const relative = [position[0] - m.x, position[1] - m.y, center[0] - m.x, center[1] - m.y]
                    const baseline = lpc?.[i]
                    if (lpc && (baseline?.scale !== r.scale || baseline.boss !== r.boss)) throw Error(`Unmatched LPC unit ${i}`)
                    const expectedRelative = baseline ? baseline.frames[action][frame].relative : r.relative ??= relative
                    if (!relative.every((n,j) => Math.abs(n - expectedRelative[j]) < 1e-6)) {
                        throw Error(`Body ${i} ${key} tick ${frame}, step ${step}: ${relative} vs ${expectedRelative}`)
                    }
                    frames[frame] ??= { key, frame: m.frame.name, geometry, row, previous: previous[i], depth: m.depth, x: m.x, y: m.y, position, center, relative }
                })
                if (records.every(r => r.frames.walking && r.frames.attacking1?.[8] && r.frames.attacking2?.[6])) break
            }
        } finally {
            for (const m of units) delete m.getAttackingAnimation
            game.loop.wake()
        }
        return records
    }, { name, reference: result.legacy, lpc })
    assert.equal(samples.length, 3)
    assert.equal(samples.filter(r => r.boss).length, 1)
    for (const r of samples) {
        assert.ok(r.rows.length > 1 && r.frames.walking && r.crossings, JSON.stringify(r))
        for (const [attack, ticks] of [['walking', 9], ['attacking1', 8], ['attacking2', 6]]) {
            assert.equal(Object.keys(r.frames[attack] ?? {}).length, ticks, JSON.stringify(r))
        }
    }
    return samples
}

async function battle(legacy = false) {
    // All playable characters on this branch have a rig. Select one legacy LPC ally explicitly.
    await page.evaluate(keys => localStorage.setItem('legacy-creature-visuals', JSON.stringify(keys)), legacy ? ['zairon', name] : ['zairon'])
    await page.reload(); await button('Continuar'); await ready()
    const roster = await page.evaluate(async name => {
        const { setRunStorageWritesSuspended } = await import('/src/game/tools/RunStorage.ts')
        setRunStorageWritesSuspended(true) // Throwaway roster; reload the same run for both visuals.
        const { CharacterRegistry } = await import('/src/game/creature/CharacterRegistry.ts')
        const { MonsterRegistry } = await import('/src/game/creature/monsters/MonsterRegistry.ts')
        const s = window.scene39
        const gl = window.game39.renderer.gl
        const renderer = gl?.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL) ?? 'canvas'
        for (const team of [s.playerTeam, s.enemyTeam]) for (const unit of [...team.getChildren()]) team.remove(unit, true, true)
        const resources = () => ({ textures: s.textures.getTextureKeys().filter(k => k.startsWith(name)), animations: s.anims.anims.keys().filter(k => k.startsWith(`${name}-`)).length })
        const units = []
        const add = (unit, team, x, y) => {
            team.add(unit); unit.refreshStats(); unit.body.reset(s.scale.width*x,s.scale.height*y)
            unit.takeDamage = () => 0; unit.gainMana = () => {}
            units.push({ name: unit.name, texture: unit.texture.key, page: unit.texture.source[0].width, origin: [unit.originX,unit.originY], size: [unit.width,unit.height], body: [unit.body.width,unit.body.height], scale: unit.baseScale })
        }
        for (const [i,key] of ['zairon','iago','dranho'].entries()) add(CharacterRegistry.create(key,s,`g39-${key}`),s.playerTeam,.28+i*.22,.72)
        let before
        for (const [i,key] of ['skeleton_necromancer',name,'zombie',name,'skeleton',name].entries()) {
            const m = MonsterRegistry.create(key,s)
            if (i === 3) m.makeBoss(m.challengeRating * 4)
            add(m,s.enemyTeam,.2+i*.12,.26)
            if (i === 1) before = resources()
        }
        s.requestStartRound()
        return { units, renderer, before, after: resources() }
    }, name)
    assert.deepEqual(roster.before, roster.after)
    assert.equal(roster.before.animations, legacy ? 16 : 20)
    assert.ok(roster.units.filter(u => u.name === name).every(u => u.page === (legacy ? result.legacy.page : result.atlas.page)))
    await page.waitForFunction(() => window.scene39.state === 'fighting')
    if (legacy) {
        result.lpcGeometry = await sampleBattle()
        return
    }
    result.battle = roster
    await capture('combat-mixed')
    result.battle.geometry = await sampleBattle(result.lpcGeometry)
    result.shield = await page.evaluate(name => {
        const s = window.scene39
        const m = s.enemyTeam.getChildren().filter(u => u.name === name).sort((a,b) => b.scale-a.scale)[0]
        m.castAbility()
        const fx = s.children.list.findLast(c => c.texture?.key === 'magic_shield')
        return { unit:[m.x,m.y], effect:[fx.x,fx.y], scale:m.scale, fxScale:fx.scale, depth:m.depth, shield:m.shield, locked:m.manaLocked }
    },name)
    assert.deepEqual(result.shield.unit,result.shield.effect)
    assert.ok(result.shield.shield > 0 && result.shield.locked)
    await capture('combat-magic-shield')
    for (const key of ['zairon','skeleton_necromancer']) {
        result.battle[key] = await page.evaluate(async ({ key, name }) => {
            const { RNG } = await import('/src/game/tools/RNG.ts')
            const s = window.scene39
            const master = [...s.playerTeam.getChildren(), ...s.enemyTeam.getChildren()].find(c => c.name === key)
            master.target = (key === 'zairon' ? s.enemyTeam : s.playerTeam).getChildren()[0]
            const pick = RNG.weightedPick
            RNG.weightedPick = () => name
            try { master.castAbility() } finally { RNG.weightedPick = pick }
            const m = master.team.minions.getChildren().at(-1)
            return { texture: m.texture.key, tint: m.tintTopLeft, textures:s.textures.getTextureKeys().filter(k => k.startsWith(name)), animations: s.anims.anims.keys().filter(k => k.startsWith(`${name}-`)).length }
        }, {key, name})
        const {texture,tint,...resources} = result.battle[key]
        assert.equal(texture,name); assert.deepEqual(resources,result.battle.before)
        assert.equal(tint,key === 'zairon' ? 0x6645aa : 0xffffff)
        // Keep the same fixed combat step for the summon FX, even on software WebGL.
        await page.evaluate(() => {
            const game = window.game39
            const circle = () => window.scene39.children.list.some(c => c.active && c.texture?.key === 'magic_circle2')
            game.loop.sleep()
            try {
                let time = performance.now()
                for (let step = 0; step < 300 && circle(); step++) game.headlessStep(time += 1000 / 60, 1000 / 60)
                if (circle()) throw Error('Summon FX still active after five seconds')
            } finally { game.loop.wake() }
        })
        await capture(key === 'zairon' ? 'summon-zairon' : 'summon-skeleton-necromancer')
    }
    await capture('combat-boss')
}

try {
    await preview(name); await preview('pilotos')
    await page.goto('/'); await button('Nova Masmorra'); await ready()
    await loads(); await reversal(); await battle(true); await battle()
    assert.deepEqual(result.errors, [])
    writeFileSync(out('armored-skeleton-check.json'), JSON.stringify(result,null,2) + '\n')
} finally {
    await browser.close()
}
