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
        for (const zoom of [2,1]) {
            if (zoom === 1) { await button('1x (escala real)'); await wait(1); await button('Ir ao impacto') }
            const shots = []
            for (const index of [6,1,2]) {
                if (index !== 6) await button('Próximo quadro')
                const poses = (await frames()).filter(s => s.key.includes('atlas-skeleton_drainer-attacking'))
                assert.equal(poses.length,8)
                assert.ok(poses.every(s => s.index === index && s.paused))
                const url = await page.evaluate(() => new Promise(resolve => game43.events.once('postrender', () => {
                    const canvas = document.createElement('canvas')
                    const sprites = scene43.children.list.filter(s => s.anims?.currentAnim?.key.includes('atlas-skeleton_drainer-attacking'))
                    const size = sprites[0].displayWidth
                    canvas.width = size * 4; canvas.height = size * 2
                    const ctx = canvas.getContext('2d')
                    for (const sprite of sprites) {
                        const [,action,dir] = sprite.anims.currentAnim.key.match(/attacking([12])-(\w+)$/)
                        const x = ['up','left','down','right'].indexOf(dir)*size
                        ctx.drawImage(game43.canvas,sprite.x-sprite.displayOriginX*sprite.scaleX,sprite.y-sprite.displayOriginY*sprite.scaleY,size,size,x,(action-1)*size,size,size)
                    }
                    resolve(canvas.toDataURL())
                })))
                shots.push(Buffer.from(url.split(',')[1],'base64'))
            }
            const {width,height} = await sharp(shots[0]).metadata()
            await sharp({create:{width,height:height*3,channels:4,background:'#101018'}})
                .composite(shots.map((input,i)=>({input,left:0,top:i*height}))).png().toFile(out(`recovery-${zoom}x.png`).pathname)
        }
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

// Capture actual post-render frames of a single one-shot, not the looping preview.
async function singleShot() {
    const crossing = !!process.env.CROSSING
    const { poses, shots, damage } = await page.evaluate(async crossing => {
        const [caster] = scene43.enemyTeam.getChildren(), [target] = scene43.playerTeam.getChildren()
        caster.body.reset(300,390); target.body.reset(480,390)
        caster.target = target
        const poses = [], shots = new Set()
        caster.startAttack()
        const attack = caster.anims.currentAnim
        caster.startCastingAbility()
        if (crossing) {
            // Drive only this sprite's delta. Phaser handles all frame changes and completion.
            const advance = caster.preUpdate.bind(caster)
            const tick = caster.anims.nextTick
            const steps = [1, 1, 1, 1, 1.75, 0.30, 0.10]
            caster.preUpdate = (time, delta) => {
                if (steps.length) advance(time, tick * steps.shift())
                else advance(time, delta)
            }
        }
        const drain = [...target.statusEffects].find(effect => effect.user === caster)
        const before = target.health
        drain.update(1)
        const damage = before - target.health
        for (let i=0; i<300; i++) {
            await new Promise(resolve => game43.events.once('postrender', () => {
                for (const p of scene43.projectiles.getChildren()) if (p.owner === caster && p.texture.key === 'deathbolt') shots.add(p)
                const { currentAnim, currentFrame } = caster.anims
                if ((currentAnim !== attack || currentFrame.isLast) && poses.at(-1)?.drawn !== caster.frame.name) {
                    const canvas = document.createElement('canvas')
                    canvas.width = canvas.height = 96
                    canvas.getContext('2d').drawImage(game43.canvas,caster.x-48,caster.y-64,96,96,0,0,96,96)
                    poses.push({ clip:currentAnim.key, index:currentFrame.index, drawn:caster.frame.name, image:canvas.toDataURL() })
                }
                resolve()
            }))
            if (caster.anims.currentAnim !== attack && caster.frame === caster.anims.currentFrame.frame) break
        }
        return { poses, shots:shots.size, damage }
    }, crossing)
    const sequence = poses.map(({clip,index,drawn}) => ({clip,index,drawn}))
    console.log({sequence,shots,damage})
    assert.deepEqual(sequence, [
        {clip:`${name}-attacking1-right`,index:6,drawn:'attacking1_right_4'},
        {clip:crossing ? `${name}-casting-right` : `${name}-attacking1-right`,index:crossing ? 1 : 6,drawn:'attacking1_right_0'},
        {clip:`${name}-casting-right`,index:1,drawn:'casting_right_0'},
    ])
    assert.equal(shots,1); assert.ok(damage>0); assert.deepEqual(result.errors,[])
    const file = crossing ? 'single-shot-crossing' : 'single-shot'
    await sharp({create:{width:288,height:96,channels:4,background:'#101018'}})
        .composite(poses.map(({image},i)=>({input:Buffer.from(image.split(',')[1],'base64'),left:96*i,top:0})))
        .png().toFile(out(`${file}.png`).pathname)
    writeFileSync(out(`${file}.json`),JSON.stringify({browser:result.browser,sequence,shots,damage},null,2)+'\n')
}

// No damage overrides: hold only the AI, let the Arcade overlap deliver the shot.
async function isolated() {
    await page.evaluate(async name => {
        const { CharacterRegistry } = await import('/src/game/creature/CharacterRegistry.ts')
        const { MonsterRegistry } = await import('/src/game/creature/monsters/MonsterRegistry.ts')
        const s = scene43
        for (const team of [s.playerTeam,s.enemyTeam]) for (const unit of [...team.getChildren()]) team.remove(unit,true,true)
        for (const [unit,team] of [[MonsterRegistry.create(name,s),s.enemyTeam],[MonsterRegistry.create('skeleton',s),s.enemyTeam],[CharacterRegistry.create('dranho',s,'victim'),s.playerTeam]]) {
            team.add(unit); unit.refreshStats(); unit.update = () => {}
        }
        s.requestStartRound()
    },name)
    await page.waitForFunction(() => scene43.state === 'fighting')
    if (process.env.SINGLE_SHOT) return singleShot()
    result.damage = await page.evaluate(async () => {
        const { VitalDrainChannel } = await import('/src/game/fx/VitalDrainChannel.ts')
        const s = scene43, [caster,ally] = s.enemyTeam.getChildren(), [target] = s.playerTeam.getChildren()
        caster.body.reset(300,390); target.body.reset(480,390); ally.body.reset(240,480)
        caster.target = target; ally.health = 1
        const frame = () => new Promise(resolve => game43.events.once('postrender', resolve))
        const visible = c => c.active && c.visible && c.alpha > 0 && c.scaleX !== 0 && c.scaleY !== 0
        const numbers = () => s.children.list.filter(c => c.front && visible(c) && visible(c.front))
        const hits = []
        let previous, health, drain, launch
        const before = () => { previous = new Set(numbers()); health = target.health }
        const record = (victim, amount, type, source) => {
            const fresh = numbers().filter(c => !previous.has(c) && c.front.tintTopLeft === 0x6600aa)
            hits.push({ victim: victim === target, amount, type, source, health, remaining: target.health,
                time: drain?.totalTimePassed, target:[target.x,target.y], numbers:fresh.map(c => [c.front.text,c.x,c.y]) })
        }
        caster.on('dealt-damage',record)
        before(); caster.startAttack()
        for (let i=0; i<300 && !hits.length; i++) {
            await frame()
            const bolt = s.projectiles.getChildren().find(p => p.active && p.owner === caster)
            if (bolt && !launch) launch = [bolt.texture.key,caster.anims.currentFrame.index]
        }
        if (hits.length !== 1) throw Error(`Deathbolt hits: ${hits.length}`)
        caster.startCastingAbility()
        drain = [...target.statusEffects].find(e => e.user === caster)
        const beam = s.children.list.find(c => c instanceof VitalDrainChannel && c.target === target && visible(c))
        const paths = [], move = beam.moveTo, line = beam.lineTo
        beam.moveTo = function(x,y) { paths.push({start:[x,y]}); return move.call(this,x,y) }
        beam.lineTo = function(x,y) { paths.at(-1).end = [x,y]; return line.call(this,x,y) }
        beam.updateBeamPosition()
        beam.moveTo = move; beam.lineTo = line
        const healing = []
        for (const delta of [1,drain.tickRate]) {
            before(); const injured = ally.health
            drain.update(delta)
            healing.push(ally.health-injured)
        }
        caster.off('dealt-damage',record)
        return { launch,hits,healing,tickRate:drain.tickRate,paths, caster:[caster.x,caster.y] }
    })
    const {launch,hits,healing,tickRate,paths,caster} = result.damage
    console.log('damage',launch,hits,healing)
    assert.deepEqual(launch,['deathbolt',6]); assert.equal(hits.length,3)
    for (const hit of hits) {
        assert.ok(hit.victim && hit.type === 'dark' && hit.amount > 0)
        assert.ok(Math.abs(hit.health-hit.remaining-hit.amount)<1e-6)
        assert.equal(hit.numbers.length,1)
        const [[text,x,y]] = hit.numbers
        assert.equal(text,String(Math.round(hit.amount)))
        assert.ok(Math.abs(x-hit.target[0])<=2 && y===hit.target[1]-18)
    }
    assert.deepEqual(hits.slice(1).map(h=>h.time),[0,tickRate])
    assert.ok(healing.every(gain=>gain>0)); assert.ok(paths.length>0)
    for (const path of paths) {
        assert.deepEqual(path.start,[hits[1].target[0],hits[1].target[1]-16])
        assert.deepEqual(path.end,[caster[0],caster[1]-18])
    }
    await capture('combat-damage')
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
    if (process.env.SINGLE_SHOT) await isolated()
    else await fullCheck()
} finally {
    await browser.close()
}

async function fullCheck() {
    if (process.env.REUSE_LOAD) {
        const previous = JSON.parse(readFileSync(out('check.json')))
        assert.equal(previous.browser, result.browser)
        for (const row of previous.load) for (const [path, hash] of Object.entries(row.files)) {
            assert.equal(createHash('sha256').update(readFileSync(`public/assets/${path}`)).digest('hex'), hash)
        }
        Object.assign(result, { load: previous.load, renderer: previous.renderer, inventory: previous.inventory })
    } else await loads()
    await isolated()
    await page.goto('/'); await button('Nova Masmorra'); await ready()
    await reversal(); await battle(); await preview()
    assert.deepEqual(result.errors, [])
    writeFileSync(out('check.json'), JSON.stringify(result,null,2) + '\n')
}
