import { createRequire } from 'node:module'
import { writeFileSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const name = 'skeleton_necromancer'
const out = file => new URL(file, import.meta.url)
const { chromium } = createRequire(import.meta.url)('playwright')
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ baseURL: process.env.GF_URL, viewport: { width: 1600, height: 1050 } })
page.setDefaultTimeout(120000)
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
    Object.defineProperty(window, 'game42', { get: () => games.findLast(g => g.canvas?.isConnected) })
    Object.defineProperty(window, 'scene42', { get: () => window.game42?.scene.getScenes(true)[0] })
})
const button = text => page.getByRole('button', { name: text, exact: true }).click()
const capture = async (file, crop) => {
    const url = await page.evaluate(() => new Promise(resolve => window.game42.events.once('postrender', () => resolve(window.game42.canvas.toDataURL()))))
    const image = sharp(Buffer.from(url.split(',')[1], 'base64'))
    if (crop) image.extract(crop)
    writeFileSync(out(`${file}.webp`), await image.webp({ lossless: true }).toBuffer())
    console.log(file)
}
const ready = () => page.waitForFunction(() => window.scene42?.sys.settings.key === 'Game' && window.scene42.canPrepare())
async function start() {
    await page.goto('/')
    await button('Nova Masmorra')
    await ready()
}

async function preview() {
    for (const view of [name, 'pilotos']) {
        await page.goto(`/preview/creature-${view}`)
        const wait = zoom => page.waitForFunction(z => window.scene42?.children.list.some(s => s.type === 'Sprite' && s.scaleX === z && s.anims.currentAnim?.key.includes('atlas-skeleton_necromancer-')), zoom)
        await button('1x (escala real)')
        await wait(1).catch(async error => {
            console.error(view, await page.evaluate(() => [location.href, window.scene42?.sys.settings.key, window.scene42?.children.list.filter(c => c.type === 'Sprite').slice(0, 4).map(c => [c.scaleX,c.anims.currentAnim?.key]), document.body.innerText.slice(-400)]))
            throw error
        })
        const frames = () => page.evaluate(() => window.scene42.children.list.filter(s => s.type === 'Sprite' && s.anims.currentAnim?.key.includes('-skeleton_necromancer-')).map(s => ({ key: s.anims.currentAnim.key, index: s.anims.currentFrame.index, paused: s.anims.isPaused, frames: s.anims.currentAnim.frames.map(f => f.textureFrame) })))
        result.preview[view] = (await frames()).length
        assert.equal(result.preview[view], view === name ? 36 : 20)
        if (view === 'pilotos') {
            await page.evaluate(() => {
                const scene = window.scene42
                const target = scene.children.list.find(s => s.type === 'Sprite' && s.texture.key.endsWith('atlas-skeleton_necromancer'))
                scene.cameras.main.setScroll(target.x - 480, 0)
            })
            const crop = { left: 0, top: 0, width: 960, height: 1040 }
            await button('Alinhar no início')
            await capture('preview-pilotos-1x', crop)
            await button('Ir ao impacto')
            await capture('preview-pilotos-impact', crop)
            continue
        }
        await button('Alinhar no início')
        await capture('preview-skeleton-necromancer-1x')
        await button('2x'); await wait(2)
        await button('Alinhar no início')
        await capture('preview-skeleton-necromancer-2x')
        for (let i = 0; i < 4; i++) await button('Próximo quadro')
        await button('Quadro anterior')
        assert.ok((await frames()).filter(s => s.key.includes('attacking')).every(s => s.index === 4 && s.paused))
        await capture('preview-skeleton-necromancer-stepped')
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
        await capture('preview-skeleton-necromancer-impact')
    }
}

async function loads() {
    const { samples, paths } = await page.evaluate(async name => {
        const { migratedCreatureVisual } = await import('/src/game/creature/visual/migratedCreatureVisual.ts')
        const { rigAtlasPaths, rigAtlasMigration } = await import('/src/game/creature/visual/CreatureVisualMigration.ts')
        const game = window.game42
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
        evidence: 'docs/evidence/gri-42/skeleton-necromancer-check.json#load', measuredAt: new Date().toISOString(), atlasSha256: { png, json } }
    console.log(result.inventory)
}

async function reversal() {
    const snapshot = () => page.evaluate(() => {
        const scene = window.scene42
        return { floor: scene.floor, gold: scene.playerGold, lives: scene.playerLives, inventory: scene.inventory.serialize(), team: scene.playerTeam.getChildren().map(c => [c.id,c.level,c.boardX,c.boardY]), store: JSON.parse(localStorage.store).map(slot => slot?.character?.id), bench: localStorage.bench }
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
            const s = window.scene42
            const m = MonsterRegistry.create(name, s)
            s.enemyTeam.add(m); m.refreshStats(); m.body.reset(s.scale.width * .5, s.scale.height * .4)
            const rng = Phaser.Math.RND, state = rng.state()
            const sample = () => Array.from({ length: 8 }, () => rng.integer())
            try {
                rng.sow(['GRI-42'])
                const expected = sample()
                rng.sow(['GRI-42'])
                const variants = Array.from({ length: 6 }, () => m.getAttackingAnimation())
                return { page: m.texture.source[0].width, variants, expected, rolls: sample(), skeleton: s.textures.get('skeleton').source[0].width }
            } finally { rng.state(state) }
        }, name)
        assert.deepEqual(result[mode].variants, ['attacking1','attacking2','attacking1','attacking2','attacking1','attacking2'])
        assert.deepEqual(result[mode].rolls, result[mode].expected)
        await capture(`reversal-${mode}`)
    }
    assert.equal(result.legacy.page, 832)
    assert.deepEqual(result.legacy.rolls, result.atlas.rolls)
    assert.notEqual(result.legacy.page, result.atlas.page)
    assert.equal(result.legacy.skeleton, result.atlas.skeleton)
}

async function battle() {
    result.battle = await page.evaluate(async name => {
        const { CharacterRegistry } = await import('/src/game/creature/CharacterRegistry.ts')
        const { MonsterRegistry } = await import('/src/game/creature/monsters/MonsterRegistry.ts')
        const s = window.scene42
        for (const team of [s.playerTeam, s.enemyTeam]) for (const unit of [...team.getChildren()]) team.remove(unit, true, true)
        const resources = () => ({ textures: s.textures.getTextureKeys().filter(k => k.startsWith(name)), animations: s.anims.anims.keys().filter(k => k.startsWith(`${name}-`)).length })
        const units = []
        const add = (unit, team, x, y) => {
            team.add(unit); unit.refreshStats(); unit.body.reset(s.scale.width*x,s.scale.height*y)
            unit.takeDamage = () => 0; unit.gainMana = () => {}
            units.push({ name: unit.name, texture: unit.texture.key, origin: [unit.originX,unit.originY], size: [unit.width,unit.height], body: [unit.body.width,unit.body.height], scale: unit.baseScale })
        }
        for (const [i,key] of ['zairon','iago','dranho'].entries()) add(CharacterRegistry.create(key,s,`g42-${key}`),s.playerTeam,.28+i*.22,.72)
        let before
        for (const [i,key] of ['skeleton_drainer',name,'zombie',name,'skeleton','slime'].entries()) {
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
    await page.waitForFunction(() => window.scene42.state === 'fighting')
    await capture('battle-skeleton-necromancer')
    result.summons = await page.evaluate(async name => {
        const { RNG } = await import('/src/game/tools/RNG.ts')
        const s = window.scene42
        const [caster,boss] = s.enemyTeam.getChildren().filter(m => m.name === name)
        const counts = () => ({ textures: s.textures.getTextureKeys().length, animations: s.anims.anims.keys().length })
        let before
        const pick = RNG.weightedPick
        const children = []
        try {
            RNG.weightedPick = () => 'skeleton'
            for (const master of [caster, boss]) {
                master.target = s.playerTeam.getChildren()[0]
                const prior = new Set(s.children.list)
                const frame = s.game.loop.frame
                master.castAbility()
                const circles = s.children.list.filter(fx => !prior.has(fx) && fx.texture?.key === 'magic_circle2')
                if (circles.length !== 1) throw Error(`Expected one new MagicCircleFx, got ${circles.length}`)
                const [circle] = circles
                before ??= counts() // first summon also registers MagicCircleFx
                const child = master.team.minions.getChildren().at(-1)
                children.push({ name: child.name, master: child.master === master, target: child.target === master.target,
                    position: [child.x,child.y], depth: child.depth, scale: child.baseScale, masterScale: master.baseScale,
                    frame, circle: { frame: s.game.loop.frame, position: [circle.x,circle.y],
                        visible: circle.active && circle.visible && circle.alpha > 0 && circle.anims.isPlaying } })
            }
        } finally { RNG.weightedPick = pick }
        return { children, before, after: counts() }
    }, name)
    assert.deepEqual(result.summons.before, result.summons.after)
    assert.ok(result.summons.children.every(c => c.name === 'skeleton' && c.master && c.target))
    assert.ok(result.summons.children[1].masterScale > result.summons.children[0].masterScale)
    for (const child of result.summons.children) {
        assert.ok(child.circle.visible)
        assert.equal(child.circle.frame, child.frame)
        assert.deepEqual(child.circle.position, child.position)
    }
    await capture('battle-summon')
    await page.evaluate(name => {
        const scene = window.scene42
        const boss = scene.enemyTeam.getChildren().filter(m => m.name === name).at(-1)
        scene.cameras.main.setZoom(2).centerOn(boss.x, boss.y)
    }, name)
    await capture('battle-boss')
}

// Fresh scene: no damage suppression, other attackers, summons or lingering projectiles.
async function isolated() {
    await page.evaluate(async name => {
        const { CharacterRegistry } = await import('/src/game/creature/CharacterRegistry.ts')
        const { MonsterRegistry } = await import('/src/game/creature/monsters/MonsterRegistry.ts')
        const s = window.scene42
        for (const team of [s.playerTeam, s.enemyTeam]) for (const unit of [...team.getChildren()]) team.remove(unit, true, true)
        const caster = MonsterRegistry.create(name, s)
        const target = CharacterRegistry.create('dranho', s, 'g42-target')
        for (const [unit, team] of [[caster,s.enemyTeam],[target,s.playerTeam]]) {
            team.add(unit); unit.refreshStats()
            unit.update = () => {} // hold formation, leave Phaser animation, physics and timers running
        }
        s.requestStartRound()
    }, name)
    await page.waitForFunction(() => window.scene42.state === 'fighting')
    const basic = await page.evaluate(async () => {
        const s = window.scene42, caster = s.enemyTeam.getChildren()[0], target = s.playerTeam.getChildren()[0]
        // Round setup places units on grid cells. Set the profile shot after it finishes.
        caster.body.reset(350,390); target.body.reset(530,390)
        caster.target = target
        const frame = () => new Promise(resolve => window.game42.events.once('postrender', resolve))
        const steps = []
        const health = target.health
        let hit
        // Sample synchronously before the damage number starts floating away.
        target.once('damage-taken', (damage, attacker) => {
            const text = s.children.list.find(c => c.visible && c.alpha > 0 && c.front?.text === String(Math.round(damage)))
            hit = { fromCaster: attacker === caster, health, remaining: target.health, damage,
                target: [target.x,target.y], text: text && { value: text.front.text, position: [text.x,text.y] } }
        })
        const recordStep = dt => {
            if (s.projectiles.getChildren().some(p => p.owner === caster && p.active)) steps.push(dt)
        }
        s.physics.world.on('worldstep',recordStep)
        caster.startAttack()
        const opening = caster.frame.name
        for (let tick = 0; tick < 300; tick++) {
            await frame()
            const bolt = s.projectiles.getChildren().find(p => p.owner === caster && p.active)
            if (!bolt) continue
            s.physics.world.off('worldstep',recordStep)
            const shot = {
                image: window.game42.canvas.toDataURL(), frame: caster.anims.currentFrame.index,
                clip: caster.anims.currentAnim.key, origin: [caster.x,caster.y],
                launch: [bolt.startX,bolt.startY], rendered: [bolt.x,bolt.y],
                speed: bolt.speed, steps, opening, release: caster.frame.name,
            }
            // Do not start another attack. Observe the rendered sprite independently of Phaser's playhead.
            for (let i = 0; i < 180 && caster.attacking; i++) {
                if (caster.frame.name === opening && !shot.recoil) {
                    shot.recoil = { clip: caster.anims.currentAnim.key, index: caster.anims.currentFrame.index,
                        displayed: caster.frame.name, fraction: caster.anims.accumulator / caster.anims.nextTick }
                    shot.recoilImage = window.game42.canvas.toDataURL()
                }
                await frame()
            }
            if (caster.attacking || !shot.recoil) throw Error('No recoil during the isolated release')
            caster.idle()
            await frame()
            shot.idle = caster.anims.currentAnim.key
            shot.idleImage = window.game42.canvas.toDataURL()
            for (let i = 0; i < 180 && !hit && bolt.active; i++) await frame()
            if (!hit || bolt.active) throw Error('Deathbolt did not resolve against Dranho')
            return { ...shot, hit, hitImage: window.game42.canvas.toDataURL() }
        }
        throw Error(`No basic Deathbolt: ${[caster.name, target.name, caster.x, target.x, caster.active, target.active, caster.attackLocked, caster.frozen, caster.attacking, caster.anims.currentAnim?.key, caster.anims.currentFrame?.index, s.state]}`)
    })
    writeFileSync(out('battle-skeleton-necromancer-impact.webp'), await sharp(Buffer.from(basic.image.split(',')[1], 'base64')).webp({lossless:true}).toBuffer())
    delete basic.image
    for (const phase of ['recoil','idle']) {
        const key = `${phase}Image`
        writeFileSync(out(`battle-${phase}.webp`), await sharp(Buffer.from(basic[key].split(',')[1], 'base64')).webp({lossless:true}).toBuffer())
        delete basic[key]
    }
    assert.notEqual(basic.opening, basic.release)
    assert.equal(basic.recoil.clip, basic.clip)
    assert.equal(basic.recoil.index, basic.frame)
    assert.ok(basic.recoil.fraction >= .5 && basic.recoil.fraction < 1)
    assert.match(basic.idle, /-idle-right$/)
    writeFileSync(out('battle-deathbolt-hit.webp'), await sharp(Buffer.from(basic.hitImage.split(',')[1], 'base64')).webp({lossless:true}).toBuffer())
    delete basic.hitImage
    const { hit } = basic
    assert.ok(hit.fromCaster && hit.remaining < hit.health)
    assert.equal(hit.text?.value, String(Math.round(hit.damage)))
    assert.ok(Math.abs(hit.text.position[0] - hit.target[0]) <= 2)
    assert.equal(hit.text.position[1], hit.target[1] - 18)
    console.log('basic',basic)
    assert.match(basic.clip,/attacking1-right$/)
    assert.equal(basic.frame,6)
    assert.deepEqual(basic.launch,basic.origin)
    // Arcade advances between animationupdate and postrender. Account for exactly those steps.
    const distance = basic.speed * basic.steps.reduce((sum,dt) => sum + dt,0)
    assert.ok(Math.abs(basic.rendered[0] - basic.origin[0] - distance) < 0.01)
    assert.equal(basic.rendered[1],basic.origin[1])
    result.basic = basic
}

try {
    const only = process.env.GF_ONLY
    if (only === 'preview') await preview()
    if (only !== 'preview') {
        await start()
        if (!only || only === 'load') await loads()
        if (!only || only === 'reversal') await reversal()
        if (!only || only === 'isolated') await isolated()
        if (!only) { await page.reload(); await button('Continuar'); await ready() }
        if (!only || only === 'battle') await battle()
        if (!only) await preview()
    }
    assert.deepEqual(result.errors, [])
    if (!only) writeFileSync(out('skeleton-necromancer-check.json'), JSON.stringify(result,null,2) + '\n')
} finally {
    await browser.close()
}
