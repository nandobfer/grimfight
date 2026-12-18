import { createRequire } from 'node:module'
import { writeFileSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const name = 'skeleton_cryomancer'
const out = file => new URL(file, import.meta.url)
const { chromium } = createRequire(import.meta.url)('playwright')
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ baseURL: process.env.GF_URL, viewport: { width: 1600, height: 1050 } })
page.setDefaultTimeout(45000)
const result = { browser: browser.version(), errors: [], preview: {} }
page.on('pageerror', e => { console.error(e); result.errors.push(String(e)) })
page.on('console', m => {
    if (['warning','error'].includes(m.type()) && /missing|texture|atlas|failed to process/i.test(m.text())) result.errors.push(m.text())
})
// Same page-local Phaser hook as GRI-86. No game-side instrumentation.
await page.addInitScript(() => {
    const games = []
    Object.defineProperty(Object.prototype, 'removeCanvas', { configurable: true, set(value) {
        Object.defineProperty(this, 'removeCanvas', { value, writable: true, configurable: true })
        if (this.scene && this.textures && this.anims) games.push(this)
    } })
    Object.defineProperty(window, 'game45', { get: () => games.findLast(g => g.canvas?.isConnected) })
    Object.defineProperty(window, 'scene45', { get: () => window.game45?.scene.getScenes(true)[0] })
})
const button = text => page.getByRole('button', { name: text, exact: true }).click()
const capture = async (file, crop) => {
    const url = await page.evaluate(() => new Promise(resolve => window.game45.events.once('postrender', () => resolve(window.game45.canvas.toDataURL()))))
    const image = sharp(Buffer.from(url.split(',')[1], 'base64'))
    if (crop) image.extract(crop)
    writeFileSync(out(`${file}.webp`), await image.webp({ lossless: true }).toBuffer())
    console.log(file)
}
const ready = () => page.waitForFunction(() => window.scene45?.sys.settings.key === 'Game' && window.scene45.canPrepare())
async function start() {
    await page.goto('/')
    await button('Nova Masmorra')
    await ready()
}

async function preview() {
    for (const view of [name, 'pilotos']) {
        await page.goto(`/preview/creature-${view}`)
        const wait = zoom => page.waitForFunction(z => window.scene45?.children.list.some(s => s.type === 'Sprite' && s.scaleX === z && s.anims.currentAnim?.key.includes('atlas-skeleton_cryomancer-')), zoom)
        await button('1x (escala real)')
        await wait(1)
        const frames = () => page.evaluate(() => window.scene45.children.list.filter(s => s.type === 'Sprite' && s.anims.currentAnim?.key.includes('-skeleton_cryomancer-')).map(s => ({ key: s.anims.currentAnim.key, index: s.anims.currentFrame.index, paused: s.anims.isPaused, frames: s.anims.currentAnim.frames.map(f => f.textureFrame) })))
        result.preview[view] = (await frames()).length
        assert.equal(result.preview[view], view === name ? 36 : 20)
        if (view === 'pilotos') {
            await page.evaluate(() => {
                const scene = window.scene45
                const target = scene.children.list.find(s => s.type === 'Sprite' && s.texture.key.endsWith('atlas-skeleton_cryomancer'))
                scene.cameras.main.setScroll(target.x - 480, 0)
            })
            await capture('preview-pilotos', { left: 0, top: 0, width: 960, height: 1040 })
            continue
        }
        await button('Alinhar no início')
        await capture('preview-cryomancer-1x')
        await button('2x'); await wait(2)
        await button('Alinhar no início')
        await capture('preview-cryomancer-2x')
        for (let i = 0; i < 4; i++) await button('Próximo quadro')
        await button('Quadro anterior')
        assert.ok((await frames()).filter(s => s.key.includes('attacking')).every(s => s.index === 4 && s.paused))
        await capture('preview-cryomancer-stepped')
        await button('Ir ao impacto')
        const hits = (await frames()).filter(s => s.key.includes('attacking'))
        assert.equal(hits.length, 16)
        const { attacks } = JSON.parse(readFileSync(`public/assets/spritesheets/monsters/${name}-rig.json`)).meta.legacy
        for (const hit of hits) {
            const [, action, dir] = hit.key.match(/(attacking[12])-(up|left|down|right)/)
            const row = attacks[action]
            assert.equal(hit.index, row.impactFrame)
            assert.equal(hit.frames.length, row.usedFramesPerRow)
            if (hit.key.includes('legacy-')) {
                const start = row.startingFrame + 13 * ['up','left','down','right'].indexOf(dir)
                assert.deepEqual(hit.frames.map(Number), Array.from({length: row.usedFramesPerRow}, (_, i) => start + i))
            }
        }
        result.preview.hits = hits
        await capture('preview-cryomancer-impact')
    }
}

async function loads() {
    const { samples, paths } = await page.evaluate(async name => {
        const { migratedCreatureVisual } = await import('/src/game/creature/visual/migratedCreatureVisual.ts')
        const { rigAtlasPaths, rigAtlasMigration } = await import('/src/game/creature/visual/CreatureVisualMigration.ts')
        const game = window.game45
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
            const ms = performance.now() - started
            if (!game.textures.exists(id) || (mode === 'atlas' && !scene.cache.json.get(`${id}-data`)?.animations)) throw Error(`Probe ${id} incomplete`)
            samples[mode].push(+ms.toFixed(2))
            game.textures.remove(id)
            scene.cache.json.remove(`${id}-data`)
            game.scene.remove(id)
        }
        return { samples, paths: rigAtlasPaths(rigAtlasMigration(name)) }
    }, name)
    const hash = path => createHash('sha256').update(readFileSync(`public/assets/${path}`)).digest('hex')
    const median = values => [...values].sort((a,b) => a-b)[3]
    const png = hash(paths.texturePath), json = hash(paths.atlasPath)
    result.load = ['legacy','atlas'].map(visual => ({
        creature: name, visual, samples: samples[visual], medianMs: median(samples[visual]),
        files: visual === 'legacy' ? { [paths.legacyPath]: hash(paths.legacyPath) } : { [paths.texturePath]: png, [paths.atlasPath]: json },
    }))
    result.inventory = { legacyMedianMs: result.load[0].medianMs, atlasMedianMs: result.load[1].medianMs, runs: 7,
        evidence: 'docs/evidence/gri-45/skeleton-cryomancer-check.json#load', measuredAt: new Date().toISOString(), atlasSha256: { png, json } }
    console.log(result.inventory)
}

async function reversal() {
    const snapshot = () => page.evaluate(() => {
        const scene = window.scene45
        return { floor: scene.floor, gold: scene.playerGold, lives: scene.playerLives, team: scene.playerTeam.getChildren().map(c => [c.id,c.level,c.boardX,c.boardY]), store: JSON.parse(localStorage.store).map(slot => slot?.character?.id), bench: localStorage.bench }
    })
    result.before = await snapshot()
    for (const mode of ['legacy','atlas']) {
        await button('Open debug menu')
        await page.getByLabel(`${name} (LPC)`, { exact: true }).click()
        await Promise.all([page.waitForEvent('load'), button('aplicar e recarregar')])
        await button('Continuar'); await ready()
        assert.deepEqual(await snapshot(), result.before)
        result[mode] = await page.evaluate(async name => {
            const { MonsterRegistry } = await import('/src/game/creature/monsters/MonsterRegistry.ts')
            const s = window.scene45
            const m = MonsterRegistry.create(name, s)
            s.enemyTeam.add(m); m.refreshStats(); m.body.reset(s.scale.width * .5, s.scale.height * .4)
            return { page: m.texture.source[0].width, attack: m.getAttackingAnimation(), skeleton: s.textures.get('skeleton').source[0].width }
        }, name)
        assert.equal(result[mode].attack, mode === 'legacy' ? 'attacking' : 'attacking1')
        await capture(`reversal-${mode}`)
    }
    assert.equal(result.legacy.page, 832)
    assert.equal(result.legacy.skeleton, result.atlas.skeleton)
}

async function battle() {
    result.battle = await page.evaluate(async name => {
        const { CharacterRegistry } = await import('/src/game/creature/CharacterRegistry.ts')
        const { MonsterRegistry } = await import('/src/game/creature/monsters/MonsterRegistry.ts')
        const s = window.scene45
        for (const team of [s.playerTeam, s.enemyTeam]) for (const unit of [...team.getChildren()]) team.remove(unit, true, true)
        const resources = () => ({ textures: s.textures.getTextureKeys().filter(k => k.startsWith(name)), animations: s.anims.anims.keys().filter(k => k.startsWith(`${name}-`)).length })
        const units = []
        const add = (unit, team, x, y) => {
            team.add(unit); unit.refreshStats(); unit.body.reset(s.scale.width*x,s.scale.height*y)
            unit.takeDamage = () => 0; unit.gainMana = () => {}
            units.push({ name: unit.name, texture: unit.texture.key, origin: [unit.originX,unit.originY], size: [unit.width,unit.height], body: [unit.body.width,unit.body.height], scale: unit.baseScale })
        }
        for (const [i,key] of ['zairon','iago','dranho'].entries()) add(CharacterRegistry.create(key,s,`g45-${key}`),s.playerTeam,.28+i*.22,.72)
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
    await page.waitForFunction(() => window.scene45.state === 'fighting')
    await capture('battle-cryomancer')
    for (const key of ['zairon','skeleton_necromancer']) {
        result.battle[key] = await page.evaluate(async ({ key, name }) => {
            const { RNG } = await import('/src/game/tools/RNG.ts')
            const s = window.scene45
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
        await page.waitForFunction(() => !window.scene45.children.list.some(c => c.active && c.texture?.key === 'magic_circle2'))
        await capture(key === 'zairon' ? 'summon-zairon' : 'summon-necromancer')
    }
    await capture('boss-cryomancer')
}

// Fresh scene: no damage suppression, other attackers, summons or lingering projectiles.
async function isolated() {
    await page.evaluate(async name => {
        const { CharacterRegistry } = await import('/src/game/creature/CharacterRegistry.ts')
        const { MonsterRegistry } = await import('/src/game/creature/monsters/MonsterRegistry.ts')
        const s = window.scene45
        for (const team of [s.playerTeam, s.enemyTeam]) for (const unit of [...team.getChildren()]) team.remove(unit, true, true)
        const caster = MonsterRegistry.create(name, s)
        const target = CharacterRegistry.create('dranho', s, 'g45-target')
        for (const [unit, team] of [[caster,s.enemyTeam],[target,s.playerTeam]]) {
            team.add(unit); unit.refreshStats()
            unit.update = () => {} // hold formation, leave Phaser animation, physics and timers running
        }
        s.requestStartRound()
    }, name)
    await page.waitForFunction(() => window.scene45.state === 'fighting')
    const basic = await page.evaluate(async () => {
        const s = window.scene45, caster = s.enemyTeam.getChildren()[0], target = s.playerTeam.getChildren()[0]
        // Round setup places units on grid cells. Set the profile shot after it finishes.
        caster.body.reset(350,390); target.body.reset(530,390)
        caster.target = target
        const frame = () => new Promise(resolve => window.game45.events.once('postrender', resolve))
        const steps = []
        const recordStep = dt => {
            if (s.projectiles.getChildren().some(p => p.owner === caster && p.active)) steps.push(dt)
        }
        s.physics.world.on('worldstep',recordStep)
        caster.startAttack()
        for (let tick = 0; tick < 300; tick++) {
            await frame()
            const shard = s.projectiles.getChildren().find(p => p.owner === caster && p.active)
            if (!shard) continue
            s.physics.world.off('worldstep',recordStep)
            return {
                image: window.game45.canvas.toDataURL(), frame: caster.anims.currentFrame.index,
                clip: caster.anims.currentAnim.key, origin: [caster.x,caster.y],
                launch: [shard.startX,shard.startY], rendered: [shard.x,shard.y],
                speed: shard.speed, steps,
            }
        }
        throw Error(`No basic IceShard: ${[caster.name, target.name, caster.x, target.x, caster.active, target.active, caster.attackLocked, caster.frozen, caster.attacking, caster.anims.currentAnim?.key, caster.anims.currentFrame?.index, s.state]}`)
    })
    writeFileSync(out('battle-cryomancer-impact.webp'), await sharp(Buffer.from(basic.image.split(',')[1], 'base64')).webp({lossless:true}).toBuffer())
    delete basic.image
    console.log('basic',basic)
    assert.match(basic.clip,/attacking1-right$/)
    assert.equal(basic.frame,6)
    assert.deepEqual(basic.launch,basic.origin)
    // Arcade advances between animationupdate and postrender. Account for exactly those steps.
    const distance = basic.speed * basic.steps.reduce((sum,dt) => sum + dt,0)
    assert.ok(Math.abs(basic.rendered[0] - basic.origin[0] - distance) < 0.01)
    assert.equal(basic.rendered[1],basic.origin[1])
    result.basic = basic
    await page.waitForFunction(() => !window.scene45.projectiles.getChildren().length && !window.scene45.children.list.some(c => c.visible && c.front?.tintTopLeft === 0x66d9ff), null, {timeout: 120000})
    const barrage = await page.evaluate(async () => {
        const { ColdHit } = await import('/src/game/fx/ColdHit.ts')
        const s = window.scene45, caster = s.enemyTeam.getChildren()[0], target = s.playerTeam.getChildren()[0]
        const health = target.health, hits = [], timers = []
        const onDamage = (victim, amount, type, source) => {
            const number = s.children.list.find(c => c.visible && c.front?.tintTopLeft === 0x66d9ff && c.front.text === String(Math.round(amount)) && Math.abs(c.x-target.x) <= 2 && c.y === target.y-18)
            hits.push({ target: victim === target, amount, type, source, text: number?.front.text, remaining: target.health })
        }
        caster.on('dealt-damage',onDamage)
        const schedule = s.scheduleRoundCall
        s.scheduleRoundCall = function (...args) {
            const timer = schedule.apply(this,args)
            timers.push(timer)
            return timer
        }
        caster.castAbility()
        s.scheduleRoundCall = schedule
        const shards = s.projectiles.getChildren().filter(p => p.owner === caster && p.texture.key === 'ice1')
        if (!shards.length || shards.length !== timers.length) throw Error('Incomplete barrage')
        let elapsed = 0, previous = 0
        const clock = (_,delta) => { previous = elapsed; elapsed += delta * s.time.timeScale }
        s.events.on('preupdate',clock)
        const records = shards.map((p,i) => {
            const record = { origin: [p.x,p.y], delay: timers[i].delay, moved: false }
            const fire = p.fire
            p.fire = function (...args) {
                record.elapsed = timers[i].elapsed
                record.tick = [previous,elapsed]
                const shot = fire.apply(this,args)
                record.launch = [shot.startX,shot.startY]
                return shot
            }
            return record
        })
        // CreatureCombat calls onHitFx immediately before emitting dealt-damage.
        const onHitFx = s.onHitFx, effects = []
        const seen = new Set(s.children.list.filter(c => c instanceof ColdHit))
        s.onHitFx = function (type,x,y,victim) {
            const fx = onHitFx.call(this,type,x,y,victim)
            if (type === 'cold' && victim === target) effects.push(fx)
            return fx
        }
        let flight, contact, checked = 0
        try {
            for (let tick = 0; tick < 300; tick++) {
                await new Promise(resolve => window.game45.events.once('postrender',resolve))
                shards.forEach((p,i) => {
                    if (p.active && records[i].launch && Math.hypot(p.x-p.startX,p.y-p.startY)>1) records[i].moved = true
                })
                if (!flight && records.some(r => r.moved)) flight = window.game45.canvas.toDataURL()
                if (effects.length !== hits.length) throw Error('Expected one ColdHit per Frost Barrage hit')
                for (; checked < hits.length; checked++) {
                    const fx = effects[checked]
                    if (!(fx instanceof ColdHit) || seen.has(fx)) throw Error(`Missing or reused ColdHit at hit ${checked+1}`)
                    seen.add(fx)
                    const animation = s.anims.get('cold-hit'), frame = fx.anims?.currentFrame
                    if (!fx.active || !fx.visible || fx.alpha <= 0 || !s.cameras.main.renderList.includes(fx) ||
                        fx.x !== target.x || fx.y !== target.y || !animation || fx.anims.currentAnim !== animation ||
                        !animation.frames.includes(frame) || fx.frame !== frame.frame || fx.texture.key !== 'ice2') {
                        throw Error(`ColdHit not rendered at target on hit ${checked+1}`)
                    }
                    hits[checked].effect = { animation: animation.key, frame: fx.frame.name, x: fx.x, y: fx.y }
                }
                if (!contact && checked) contact = window.game45.canvas.toDataURL()
                if (shards.every(p => !p.active)) break
            }
        } finally {
            s.onHitFx = onHitFx
            caster.off('dealt-damage',onDamage)
            s.events.off('preupdate',clock)
        }
        return { health, remaining:target.health, records, hits, flight, contact }
    })
    const { flight, contact, ...report } = barrage
    console.log('barrage',report)
    assert.ok(report.remaining < report.health)
    assert.equal(report.hits.length,report.records.length)
    for (const r of report.records) {
        assert.deepEqual(r.launch,r.origin)
        assert.equal(r.elapsed,r.delay)
        assert.ok(r.tick[0] < r.delay && r.delay <= r.tick[1])
        assert.ok(r.moved)
    }
    for (const hit of report.hits) {
        assert.ok(hit.target && hit.type === 'cold' && hit.source === 'Frost Barrage' && hit.amount > 0)
        assert.equal(hit.text,String(Math.round(hit.amount)))
    }
    for (const [file,image] of [['battle-frost-barrage',flight],['battle-frost-barrage-hit',contact]]) {
        writeFileSync(out(`${file}.webp`),await sharp(Buffer.from(image.split(',')[1],'base64')).webp({lossless:true}).toBuffer())
    }
    result.barrage = report
}

try {
    const only = process.env.GF_ONLY
    if (!only || only === 'preview') await preview()
    if (only !== 'preview') {
        await start()
        if (!only || only === 'load') await loads()
        if (!only || only === 'reversal') await reversal()
        if (!only || only === 'isolated') await isolated()
        if (!only) { await page.reload(); await button('Continuar'); await ready() }
        if (!only || only === 'battle') await battle()
    }
    assert.deepEqual(result.errors, [])
    if (!only) writeFileSync(out('skeleton-cryomancer-check.json'), JSON.stringify(result,null,2) + '\n')
} finally {
    await browser.close()
}
