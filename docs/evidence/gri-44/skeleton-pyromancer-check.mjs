import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const name = 'skeleton_pyromancer'
const atlas = JSON.parse(readFileSync(`public/assets/spritesheets/monsters/${name}-rig.json`))
const out = file => new URL(file, import.meta.url)
const { chromium } = createRequire(import.meta.url)('playwright')
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ baseURL: process.env.GF_URL, viewport: { width: 1600, height: 1050 } })
page.setDefaultTimeout(240000)
const report = { browser: browser.version(), errors: [], preview: {} }
page.on('pageerror', e => { console.error(e); report.errors.push(String(e)) })
page.on('console', m => {
    if (['warning', 'error'].includes(m.type()) && /missing|texture|atlas|failed to process/i.test(m.text())) report.errors.push(m.text())
})
// Page-only game handle, as in GRI-45. Also works when React replaces the canvas.
await page.addInitScript(() => {
    const games = []
    Object.defineProperty(Object.prototype, 'removeCanvas', { configurable: true, set(value) {
        Object.defineProperty(this, 'removeCanvas', { value, writable: true, configurable: true })
        if (this.scene && this.textures && this.anims) games.push(this)
    } })
    Object.defineProperty(window, 'game44', { get: () => games.findLast(g => g.canvas?.isConnected) })
    Object.defineProperty(window, 'scene44', { get: () => window.game44?.scene.getScenes(true)[0] })
    window.nextRender = () => new Promise(resolve => window.game44.events.once('postrender', resolve))
})
const button = text => page.getByRole('button', { name: text, exact: true }).click()
async function capture(file, url, crop) {
    url ??= await page.evaluate(async () => { await window.nextRender(); return window.game44.canvas.toDataURL() })
    const image = sharp(Buffer.from(url.split(',')[1], 'base64'))
    if (crop) image.extract(crop)
    writeFileSync(out(`${file}.webp`), await image.webp({ lossless: true }).toBuffer())
    console.log(file)
}
const ready = () => page.waitForFunction(() => window.scene44?.sys.settings.key === 'Game' && window.scene44.canPrepare())

async function preview() {
    for (const view of [name, 'pilotos']) {
        await page.goto(`/preview/creature-${view}`)
        const wait = zoom => page.waitForFunction(({ name, zoom }) => window.scene44?.children.list.some(s => s.scaleX === zoom && s.anims?.currentAnim?.key.includes(`atlas-${name}-`)), { name, zoom })
        const frames = () => page.evaluate(name => window.scene44.children.list.filter(s => s.anims?.currentAnim?.key.includes(`-${name}-`)).map(s => ({ key: s.anims.currentAnim.key, index: s.anims.currentFrame.index, paused: s.anims.isPaused, frames: s.anims.currentAnim.frames.map(f => f.textureFrame) })), name)
        await button('1x (escala real)'); await wait(1)
        report.preview[view] = (await frames()).length
        assert.equal(report.preview[view], view === name ? 36 : 20)
        if (view === 'pilotos') {
            await page.evaluate(name => {
                const scene = window.scene44
                const target = scene.children.list.find(s => s.texture?.key.endsWith(`atlas-${name}`))
                scene.cameras.main.setScroll(target.x - 480, 0)
            }, name)
            await capture('preview-pilotos-1x', null, { left: 0, top: 0, width: 960, height: 1040 })
            continue
        }
        await button('Alinhar no início'); await capture('preview-skeleton-pyromancer-1x')
        await button('2x'); await wait(2)
        await button('Alinhar no início'); await capture('preview-skeleton-pyromancer-2x')
        for (let i = 0; i < 4; i++) await button('Próximo quadro')
        await button('Quadro anterior')
        assert.ok((await frames()).filter(s => s.key.includes('attacking')).every(s => s.index === 4 && s.paused))
        await capture('preview-skeleton-pyromancer-stepped')
        await button('Ir ao impacto')
        const hits = (await frames()).filter(s => s.key.includes('attacking'))
        assert.equal(hits.length, 16)
        for (const hit of hits) {
            const [, action, dir] = hit.key.match(/(attacking[12])-(up|left|down|right)/)
            const row = atlas.meta.legacy.attacks[action]
            assert.equal((hit.index - 1) / hit.frames.length, (row.impactFrame - 1) / row.usedFramesPerRow)
            if (hit.key.includes('legacy-')) {
                const start = row.startingFrame + 13 * ['up','left','down','right'].indexOf(dir)
                assert.deepEqual(hit.frames.map(Number), Array.from({ length: row.usedFramesPerRow }, (_, i) => start + i))
            }
        }
        report.preview.hits = hits
        await capture('preview-skeleton-pyromancer-impact')
    }
}

async function loads() {
    const { samples, paths } = await page.evaluate(async name => {
        const { migratedCreatureVisual } = await import('/src/game/creature/visual/migratedCreatureVisual.ts')
        const { rigAtlasPaths, rigAtlasMigration } = await import('/src/game/creature/visual/CreatureVisualMigration.ts')
        const game = window.game44, samples = { legacy: [], atlas: [] }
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
            const ms = performance.now() - started
            if (!game.textures.exists(id) || (mode === 'atlas' && !scene.cache.json.get(`${id}-data`)?.animations)) throw Error(`Probe ${id} incomplete`)
            samples[mode].push(+ms.toFixed(2))
            game.textures.remove(id); scene.cache.json.remove(`${id}-data`); game.scene.remove(id)
        }
        return { samples, paths: rigAtlasPaths(rigAtlasMigration(name)) }
    }, name)
    const hash = path => createHash('sha256').update(readFileSync(`public/assets/${path}`)).digest('hex')
    const png = hash(paths.texturePath), json = hash(paths.atlasPath)
    report.load = ['legacy','atlas'].map(visual => ({
        creature: name, visual, samples: samples[visual], medianMs: [...samples[visual]].sort((a,b) => a-b)[3],
        files: visual === 'legacy' ? { [paths.legacyPath]: hash(paths.legacyPath) } : { [paths.texturePath]: png, [paths.atlasPath]: json },
    }))
    report.inventory = { legacyMedianMs: report.load[0].medianMs, atlasMedianMs: report.load[1].medianMs, runs: 7,
        evidence: 'docs/evidence/gri-44/skeleton-pyromancer-check.json#load', measuredAt: new Date().toISOString(), atlasSha256: { png, json } }
    console.log(report.inventory)
}

async function reversal() {
    const snapshot = () => page.evaluate(async () => {
        const { RUN_STORAGE_KEYS } = await import('/src/game/tools/RunStorage.ts')
        const s = window.scene44
        return {
            stored: Object.fromEntries(RUN_STORAGE_KEYS.map(key => [key, localStorage.getItem(key)])),
            hydrated: {
                progress: s.getProgress(), team: s.playerTeam.getChildren().map(c => c.getDto()),
                store: s.playerTeam.store.items, bench: s.playerTeam.bench.characters,
            },
        }
    })
    assert.ok(await page.evaluate(async () => {
        const { ItemRegistry } = await import('/src/game/systems/Items/ItemRegistry.ts')
        const s = window.scene44
        s.playerTeam.getChildren()[0].equipItem(ItemRegistry.create('belt', s))
        s.spawnItem('bow')
        return s.saveRunBeforeReload()
    }))
    report.before = await snapshot()
    assert.ok(report.before.hydrated.team[0].items.includes('belt'))
    assert.ok(JSON.parse(report.before.stored.characters)[0].items.includes('belt'))
    assert.ok(report.before.hydrated.progress.availableItems.includes('bow'))
    report.reloaded = {}
    for (const mode of ['legacy','atlas']) {
        assert.deepEqual(await snapshot(), report.before)
        await button('Open debug menu')
        await page.getByLabel(`${name} (LPC)`, { exact: true }).click()
        await Promise.all([page.waitForEvent('load'), button('aplicar e recarregar')])
        await button('Continuar'); await ready()
        report.reloaded[mode] = await snapshot()
        assert.deepEqual(report.reloaded[mode], report.before)
        report[mode] = await page.evaluate(async name => {
            const { MonsterRegistry } = await import('/src/game/creature/monsters/MonsterRegistry.ts')
            const s = window.scene44, m = MonsterRegistry.create(name, s)
            s.enemyTeam.add(m); m.refreshStats(); m.body.reset(s.scale.width * .5, s.scale.height * .29)
            return { page: m.texture.source[0].width, attack: m.getAttackingAnimation(), skeleton: s.textures.get('skeleton').source[0].width, body: [m.body.width,m.body.height], origin: [m.originX,m.originY] }
        }, name)
        assert.equal(report[mode].attack, mode === 'legacy' ? 'attacking' : 'attacking1')
        await capture(`reversal-${mode}`)
    }
    assert.equal(report.legacy.page, 832)
    for (const key of ['skeleton','body','origin']) assert.deepEqual(report.legacy[key], report.atlas[key])
}

async function setup(isolated) {
    const formation = await page.evaluate(async ({ name, isolated }) => {
        const { CharacterRegistry } = await import('/src/game/creature/CharacterRegistry.ts')
        const { MonsterRegistry } = await import('/src/game/creature/monsters/MonsterRegistry.ts')
        const s = window.scene44
        for (const team of [s.playerTeam,s.enemyTeam]) for (const unit of [...team.getChildren()]) team.remove(unit,true,true)
        window.resources = () => ({ textures: s.textures.getTextureKeys().filter(k => k.startsWith(name)), animations: s.anims.anims.keys().filter(k => k.startsWith(`${name}-`)).length })
        const units = []
        const add = (unit, team, x, y) => {
            team.add(unit); unit.refreshStats(); unit.body.reset(s.scale.width*x,s.scale.height*y)
            if (isolated) unit.update = () => {}
            else { unit.takeDamage = () => 0; unit.gainMana = () => {} }
            units.push({ name: unit.name, texture: unit.texture.key, origin: [unit.originX,unit.originY], size: [unit.width,unit.height], body: [unit.body.width,unit.body.height], scale: unit.baseScale })
        }
        for (const [i,key] of (isolated ? ['dranho'] : ['zairon','iago','dranho']).entries()) add(CharacterRegistry.create(key,s,`g44-${key}`),s.playerTeam,.28+i*.22,.72)
        let before
        // Sample after the unit's real update, when depth uses the sprite position
        // before Arcade applies this step's displacement in postUpdate.
        window.tracks44 = []
        const track = m => {
            const samples = [], update = m.update
            const state = { samples, stop: () => { m.update = update } }
            window.tracks44.push(state)
            m.update = function (...args) {
                update.apply(this, args)
                if (s.state !== 'fighting') return
                const row = s.grid.worldToCell(m.x, m.y)?.row
                const clip = m.anims.currentAnim?.key, index = m.anims.currentFrame?.index
                if (row === undefined || !clip) return
                const last = samples.at(-1)
                if (last?.row === row && last.clip === clip && last.index === index) return
                const { body } = m
                const action = clip.match(/-(attacking[12])-/)?.[1]
                const impact = !!action && index === m.getAttackAnimationImpactFrame(action)
                samples.push({ clip, index, impact, frame: m.frame.name, row, depth: m.depth, x: m.x, y: m.y,
                    size: [m.width,m.height], origin: [m.originX,m.originY], scale: [m.scaleX,m.scaleY],
                    body: [body.width,body.height], offset: [body.offset.x,body.offset.y],
                    displayOrigin: [m.displayOriginX,m.displayOriginY] })
                if (impact) state.done = true
            }
        }
        for (const [i,key] of (isolated ? [name] : ['skeleton_necromancer',name,'zombie',name,'skeleton','armored_skeleton']).entries()) {
            const m = MonsterRegistry.create(key,s)
            if (i === 3) m.makeBoss(m.challengeRating * 4)
            add(m,s.enemyTeam,.2+i*.12,.26)
            if (key === name) {
                before ??= window.resources()
                if (!isolated) track(m)
            }
        }
        s.requestStartRound()
        return { units, before, after: window.resources() }
    }, { name, isolated })
    assert.deepEqual(formation.before, formation.after)
    assert.equal(formation.before.animations,20)
    await page.waitForFunction(() => window.scene44.state === 'fighting')
    return formation
}

async function battle() {
    report.battle = await setup(false)
    await capture('battle-skeleton-pyromancer')
    report.battle.tracks = await page.evaluate(async () => {
        const tracks = window.tracks44
        try {
            for (let i = 0; i < 480 && !tracks.every(t => t.done); i++) await window.nextRender()
            return tracks.map(t => t.samples)
        } finally { tracks.forEach(t => t.stop()) }
    })
    const units = report.battle.units.filter(u => u.name === name)
    assert.equal(report.battle.tracks.length, 2)
    assert.ok(units[1].scale > units[0].scale)
    for (const [i, samples] of report.battle.tracks.entries()) {
        const scale = units[i].scale
        const walk = samples.filter(s => s.clip.includes('-walking-'))
        assert.ok(new Set(walk.map(s => s.row)).size >= 2, `Missing walking row change: ${JSON.stringify(walk)}`)
        assert.ok(samples.some((s,j) => s.impact && s.index === 11 && samples[j-1]?.frame !== s.frame), `Missing release for unit ${i}`)
        for (const sample of samples) {
            assert.equal(sample.depth, sample.row, JSON.stringify(sample))
            assert.deepEqual(sample.origin, [atlas.meta.origin.x,atlas.meta.origin.y])
            assert.deepEqual(sample.size, [atlas.meta.frameSize.w,atlas.meta.frameSize.h])
            assert.deepEqual(sample.scale, [scale,scale])
            assert.deepEqual(sample.offset, [0,0])
            assert.deepEqual(sample.displayOrigin, sample.size.map((n,axis) => n * sample.origin[axis]))
            assert.deepEqual(sample.body, sample.size.map(n => n * scale))
        }
    }
    for (const key of ['zairon','skeleton_necromancer']) {
        const summon = await page.evaluate(async ({ key, name }) => {
            const { RNG } = await import('/src/game/tools/RNG.ts')
            const s = window.scene44
            const master = [...s.playerTeam.getChildren(), ...s.enemyTeam.getChildren()].find(c => c.name === key)
            master.target = (key === 'zairon' ? s.enemyTeam : s.playerTeam).getChildren()[0]
            const pick = RNG.weightedPick
            RNG.weightedPick = () => name
            try { master.castAbility() } finally { RNG.weightedPick = pick }
            const m = master.team.minions.getChildren().at(-1)
            return { texture: m.texture.key, tint: m.tintTopLeft, resources: window.resources() }
        }, { key, name })
        report.battle[key] = summon
        assert.equal(summon.texture,name)
        assert.deepEqual(summon.resources,report.battle.before)
        if (key === 'zairon') assert.equal(summon.tint,0x6645aa)
        await page.evaluate(async () => {
            const scene = window.scene44
            const circles = scene.children.list.filter(c => c.active && c.texture?.key === 'magic_circle2')
            scene.setManualGameSpeed(2)
            for (let i = 0; i < 60 && circles.some(c => c.active); i++) await window.nextRender()
            scene.setManualGameSpeed(1)
        })
        await capture(key === 'zairon' ? 'summon-zairon' : 'summon-necromancer')
    }
    await capture('boss-skeleton-pyromancer')
}

async function isolated() {
    await setup(true)
    const basic = await page.evaluate(async () => {
        const s = window.scene44, caster = s.enemyTeam.getChildren()[0], target = s.playerTeam.getChildren()[0]
        caster.body.reset(350,390); target.body.reset(530,390); caster.target = target
        const { Fireball } = await import('/src/game/objects/Projectile/Fireball.ts')
        const health = target.health, hits = []
        const record = (victim, amount, type, source) => {
            // DamageNumbers starts at the victim, before its drift tween runs.
            const label = s.children.list.find(c => c.visible && c.front?.text === String(Math.round(amount)) && c.back?.visible)
            hits.push({ target: victim === target, amount, type, source, position: [victim.x,victim.y],
                label: label && { text: label.front.text, x: label.x, y: label.y } })
        }
        caster.on('dealt-damage', record)
        try {
            caster.startAttack()
            let projectile, shot, impactImage
            for (let i = 0; i < 300; i++) {
                await window.nextRender()
                if (!projectile) {
                    projectile = s.projectiles.getChildren().find(p => p instanceof Fireball && p.owner === caster && p.active)
                    if (!projectile) continue
                    shot = { image: window.game44.canvas.toDataURL(), frame: caster.anims.currentFrame.index, clip: caster.anims.currentAnim.key,
                        origin: [caster.x,caster.y], launch: [projectile.startX,projectile.startY], texture: projectile.texture.key }
                }
                if (!impactImage && hits.length) impactImage = window.game44.canvas.toDataURL()
                if (!projectile.active && !s.projectiles.getChildren().length) {
                    await window.nextRender()
                    return { ...shot, health, remaining: target.health, hits, impactImage }
                }
            }
            throw Error('Fireball did not complete its flight')
        } finally { caster.off('dealt-damage', record) }
    })
    await capture('battle-fireball',basic.image); delete basic.image
    assert.match(basic.clip,/attacking1-right$/)
    assert.equal(basic.frame,11); assert.deepEqual(basic.launch,basic.origin)
    assert.equal(basic.hits.length, 1)
    const [strike] = basic.hits
    assert.ok(strike.target && strike.type === 'fire' && strike.amount > 0)
    assert.ok(basic.remaining < basic.health && Math.abs(basic.health - basic.remaining - strike.amount) < 1e-6)
    assert.equal(strike.label.text, String(Math.round(strike.amount)))
    assert.ok(Math.abs(strike.label.x - strike.position[0]) <= 2)
    assert.equal(strike.label.y, strike.position[1] - 18)
    assert.ok(basic.impactImage)
    await capture('battle-fireball-hit',basic.impactImage); delete basic.impactImage
    report.basic = basic
    const pumpkin = await page.evaluate(async () => {
        const { ExplosivePumpkinFx } = await import('/src/game/fx/ExplosivePumpkinFx.ts')
        const s = window.scene44, caster = s.enemyTeam.getChildren()[0], target = s.playerTeam.getChildren()[0]
        s.setManualGameSpeed(2)
        const hits = [], health = target.health, point = target.randomPointAround()
        const random = target.randomPointAround
        target.randomPointAround = () => point
        try { caster.castAbility() } finally { target.randomPointAround = random }
        const fx = s.children.list.find(c => c.active && c instanceof ExplosivePumpkinFx)
        const origin = [fx.x,fx.y], callback = fx.frameIndexCallback
        const record = (victim, amount, type, source) => hits.push({ target: victim === target, amount, type, source, frame: fx.anims.currentFrame.index })
        caster.on('dealt-damage',record)
        let image, explosion
        for (let i = 0; i < 300 && fx.active; i++) {
            await window.nextRender()
            if (!image && fx.anims?.currentFrame?.index >= callback / 2) image = window.game44.canvas.toDataURL()
            if (!explosion && hits.length) explosion = window.game44.canvas.toDataURL()
        }
        caster.off('dealt-damage',record)
        s.setManualGameSpeed(1)
        return { point: [point.x,point.y], origin, health, remaining: target.health, hits, callback, image, explosion, active: fx.active }
    })
    console.log('pumpkin',pumpkin.hits)
    assert.deepEqual(pumpkin.origin,pumpkin.point); assert.equal(pumpkin.active,false)
    assert.equal(pumpkin.hits.length,1); assert.ok(pumpkin.remaining < pumpkin.health)
    const [hit] = pumpkin.hits
    assert.ok(hit.target && hit.type === 'fire' && hit.source === 'Explosive Pumpkin' && hit.frame >= pumpkin.callback)
    await capture('battle-explosive-pumpkin',pumpkin.image); delete pumpkin.image
    await capture('battle-explosion',pumpkin.explosion); delete pumpkin.explosion
    report.pumpkin = pumpkin
}

try {
    const only = process.env.GF_ONLY
    if (!only || only === 'preview') await preview()
    if (only !== 'preview') {
        await page.goto('/'); await button('Nova Masmorra'); await ready()
        if (!only || only === 'load') await loads()
        if (!only || only === 'reversal') await reversal()
        if (!only || only === 'isolated') await isolated()
        if (!only) { await page.reload(); await button('Continuar'); await ready() }
        if (!only || only === 'battle') await battle()
    }
    assert.deepEqual(report.errors, [])
    const file = out('skeleton-pyromancer-check.json')
    if (!only) writeFileSync(file, JSON.stringify(report,null,2) + '\n')
    else if (['reversal','isolated','battle'].includes(only)) {
        const saved = JSON.parse(readFileSync(file))
        assert.equal(saved.browser, report.browser)
        const keys = { reversal: ['before','reloaded','legacy','atlas'], isolated: ['basic','pumpkin'], battle: ['battle'] }
        for (const key of keys[only]) saved[key] = report[key]
        writeFileSync(file, JSON.stringify(saved,null,2) + '\n')
    }
} finally { await browser.close() }
