import { createRequire } from 'node:module'
import { writeFileSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const name = 'skeleton_archer'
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
// Page-local access to the current Phaser scene, including after reload (GRI-45).
await page.addInitScript(() => {
    const games = []
    Object.defineProperty(Object.prototype, 'removeCanvas', { configurable: true, set(value) {
        Object.defineProperty(this, 'removeCanvas', { value, writable: true, configurable: true })
        if (this.scene && this.textures && this.anims) games.push(this)
    } })
    Object.defineProperty(window, 'game40', { get: () => games.findLast(g => g.canvas?.isConnected) })
    Object.defineProperty(window, 'scene40', { get: () => window.game40?.scene.getScenes(true)[0] })
})
const button = text => page.getByRole('button', { name: text, exact: true }).click()
async function capture(file, pilots = false) {
    const url = await page.evaluate(() => new Promise(resolve => window.game40.events.once('postrender', () => resolve(window.game40.canvas.toDataURL()))))
    const image = sharp(Buffer.from(url.split(',')[1], 'base64'))
    if (pilots) image.extract({ left: 0, top: 0, width: 960, height: 1040 })
    writeFileSync(out(`${file}.webp`), await image.webp({ lossless: true }).toBuffer())
    console.log(file)
}
async function preview(view) {
    await page.goto(`/preview/creature-${view}`)
    const pilots = view === 'pilotos'
    const wait = zoom => page.waitForFunction(z => window.scene40?.children.list.some(s => s.type === 'Sprite' && s.scaleX === z && s.anims.currentAnim?.key.includes('atlas-skeleton_archer-')), zoom)
    const frames = () => page.evaluate(() => window.scene40.children.list.filter(s => s.type === 'Sprite' && s.anims.currentAnim?.key.includes('-skeleton_archer-')).map(s => ({ key: s.anims.currentAnim.key, index: s.anims.currentFrame.index, paused: s.anims.isPaused, frames: s.anims.currentAnim.frames.map(f => f.textureFrame) })))
    await button('1x (escala real)'); await wait(1)
    result.preview[view] = (await frames()).length
    assert.equal(result.preview[view], pilots ? 20 : 36)
    if (pilots) await page.evaluate(() => {
        const s = window.scene40
        const target = s.children.list.find(c => c.type === 'Sprite' && c.texture.key.endsWith('atlas-skeleton_archer'))
        s.cameras.main.setScroll(target.x - 480, 0)
    })
    await button('Alinhar no início')
    await capture(pilots ? 'preview-pilotos-1x' : 'preview-skeleton-archer-1x', pilots)
    if (!pilots) {
        await button('2x'); await wait(2); await button('Alinhar no início')
        await capture('preview-skeleton-archer-2x')
    }
    for (let i = 0; i < 4; i++) await button('Próximo quadro')
    await button('Quadro anterior')
    assert.ok((await frames()).filter(s => s.key.includes('attacking')).every(s => s.index === 4 && s.paused))
    if (pilots) return capture('preview-pilotos-stepped', true)
    await button('Ir ao impacto')
    const hits = (await frames()).filter(s => s.key.includes('attacking'))
    assert.equal(hits.length, 16)
    for (const hit of hits) {
        assert.equal(hit.index, 9)
        assert.equal(hit.frames.length, 13)
        if (hit.key.includes('legacy-')) {
            const start = 208 + 13 * ['up','left','down','right'].indexOf(hit.key.split('-').at(-1))
            assert.deepEqual(hit.frames.map(Number), Array.from({length: 13}, (_, i) => start + i))
        }
    }
    result.preview.hits = hits.map(({key,index}) => ({key,index}))
    await capture('preview-skeleton-archer-impact')
}

async function loads() {
    const { samples, paths } = await page.evaluate(async name => {
        const { migratedCreatureVisual } = await import('/src/game/creature/visual/migratedCreatureVisual.ts')
        const { rigAtlasPaths, rigAtlasMigration } = await import('/src/game/creature/visual/CreatureVisualMigration.ts')
        const game = window.game40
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
            const texture = game.textures.get(id)
            const keys = mode === 'atlas' ? scene.cache.json.get(`${id}-data`)?.animations?.attacking1_down : [234]
            if (!keys?.length || !keys.every(key => texture.has(key))) throw Error(`Probe ${id} incomplete`)
            samples[mode].push(+ms.toFixed(2))
            game.textures.remove(id); scene.cache.json.remove(`${id}-data`); game.scene.remove(id)
        }
        return { samples, paths: rigAtlasPaths(rigAtlasMigration(name)) }
    }, name)
    const hash = path => createHash('sha256').update(readFileSync(`public/assets/${path}`)).digest('hex')
    result.load = loadRows(samples, paths, hash)
    result.inventory = { legacyMedianMs: result.load[0].medianMs, atlasMedianMs: result.load[1].medianMs, runs: 7,
        evidence: 'docs/evidence/gri-40/skeleton-archer-check.json#load', measuredAt: new Date().toISOString(),
        atlasSha256: { png: hash(paths.texturePath), json: hash(paths.atlasPath) } }
    console.log(result.inventory)
}

function loadRows(samples, paths, hash) {
    return ['legacy','atlas'].map(visual => ({
        creature: name, visual, samples: samples[visual], medianMs: [...samples[visual]].sort((a,b) => a-b)[3],
        files: visual === 'legacy' ? { [paths.legacyPath]: hash(paths.legacyPath) } : { [paths.texturePath]: hash(paths.texturePath), [paths.atlasPath]: hash(paths.atlasPath) },
    }))
}

const ready = () => page.waitForFunction(() => window.scene40?.sys.settings.key === 'Game' && window.scene40.canPrepare())
async function reversal() {
    const snapshot = () => page.evaluate(() => {
        const s = window.scene40
        return { floor: s.floor, gold: s.playerGold, lives: s.playerLives, team: s.playerTeam.getChildren().map(c => [c.id,c.level,c.boardX,c.boardY]), store: JSON.parse(localStorage.store).map(slot => slot?.character?.id), bench: localStorage.bench }
    })
    result.before = await snapshot()
    for (const mode of ['legacy','atlas']) {
        await button('Open debug menu')
        await page.getByLabel(`${name} (LPC)`, { exact: true }).click()
        await Promise.all([page.waitForEvent('load'), button('aplicar e recarregar')])
        await button('Continuar'); await ready()
        const resumed = await snapshot()
        assert.deepEqual(resumed, result.before)
        result[mode] = await page.evaluate(async name => {
            const { MonsterRegistry } = await import('/src/game/creature/monsters/MonsterRegistry.ts')
            const s = window.scene40, m = MonsterRegistry.create(name, s)
            s.enemyTeam.add(m); m.refreshStats(); m.body.reset(s.scale.width * .5, s.scale.height * .23)
            return { page: m.texture.source[0].width, geometry: [m.originX,m.originY,m.width,m.height,m.body.width,m.body.height], skeleton: s.textures.get('skeleton').source[0].width }
        }, name)
        await capture(`reversal-${mode}`)
    }
    assert.equal(result.legacy.page, 832)
    assert.notEqual(result.atlas.page, 832)
    assert.deepEqual(result.legacy.geometry,result.atlas.geometry)
    assert.equal(result.legacy.skeleton, result.atlas.skeleton)
}

async function battle() {
    result.battle = await page.evaluate(async name => {
        const { CharacterRegistry } = await import('/src/game/creature/CharacterRegistry.ts')
        const { MonsterRegistry } = await import('/src/game/creature/monsters/MonsterRegistry.ts')
        const s = window.scene40
        for (const team of [s.playerTeam, s.enemyTeam]) for (const unit of [...team.getChildren()]) team.remove(unit, true, true)
        const add = (unit, team) => {
            team.add(unit); unit.refreshStats(); unit.update = () => {}
        }
        add(CharacterRegistry.create('zairon',s,'g40-zairon'),s.playerTeam)
        add(CharacterRegistry.create('dranho',s,'g40-target'),s.playerTeam)
        const sizes = []
        for (const [i,key] of [name,'skeleton_necromancer','zombie',name,'skeleton','armored_skeleton'].entries()) {
            const m = MonsterRegistry.create(key,s)
            if (i === 3) m.makeBoss(m.challengeRating * 4)
            add(m,s.enemyTeam); sizes.push([key,m.baseScale])
        }
        s.requestStartRound()
        return { sizes }
    }, name)
    await page.waitForFunction(() => window.scene40.state === 'fighting')
    const resources = () => page.evaluate(name => ({ textures: window.game40.textures.getTextureKeys().filter(k => k.startsWith(name)), animations: window.game40.anims.anims.keys().filter(k => k.startsWith(`${name}-`)).length }), name)
    result.battle.resources = await resources()
    assert.deepEqual(result.battle.resources, { textures: [name], animations: 20 })
    result.battle.shots = await page.evaluate(async () => {
        const s = window.scene40, enemies = s.enemyTeam.getChildren(), [zairon,target] = s.playerTeam.getChildren()
        enemies.forEach((unit,i) => unit.body.reset(165+i*88,275))
        zairon.body.reset(470,485); target.body.reset(380,390)
        const m = enemies[0], shots = []
        m.body.reset(220,390)
        const takeDamage = target.takeDamage.bind(target)
        target.takeDamage = (...args) => {
            const before = target.health
            const value = takeDamage(...args)
            if (args[1] === m && args[5] === m.abilityName) window.piercingHit = { before, after: target.health, ability: args[5] }
            return value
        }
        m.target = target
        const { Arrow } = await import('/src/game/objects/Projectile/Arrow.ts')
        const fire = Arrow.prototype.fire
        Arrow.prototype.fire = function(...args) {
            const value = fire.apply(this,args)
            if (this.owner === m) {
                const shot = { frame: m.anims.currentFrame.index, origin: [m.x,m.y], launch: [this.startX,this.startY], velocity: [this.body.velocity.x,this.body.velocity.y] }
                shots.push(shot)
                s.events.once('render', () => {
                    if (s.cameras.main.renderList.includes(this)) shot.visual = [this.x,this.y]
                })
            }
            return value
        }
        try {
            const clips = []
            for (const action of ['idle','walking']) {
                m.play(`skeleton_archer-${action}-right`)
                await new Promise(resolve => window.game40.events.once('postrender',resolve))
                clips.push(m.anims.currentAnim.key)
            }
            m.startAttack()
            window.transitions = [...clips, m.anims.currentAnim.key]
            for (let i=0; i<200 && !shots.length; i++) await new Promise(resolve => window.game40.events.once('postrender',resolve))
            window.release = window.game40.canvas.toDataURL()
            m.castAbility()
            window.piercing = s.projectiles.getChildren().findLast(p => p.owner === m)
            await new Promise(resolve => window.game40.events.once('postrender',resolve))
            return shots
        } finally { Arrow.prototype.fire = fire }
    })
    const release = await page.evaluate(() => window.release)
    writeFileSync(out('battle-skeleton-archer.webp'), await sharp(Buffer.from(release.split(',')[1],'base64')).webp({lossless:true}).toBuffer())
    assert.equal(result.battle.shots.length,2)
    for (const shot of result.battle.shots) {
        assert.deepEqual(shot.origin,shot.launch)
        assert.ok(shot.visual && shot.visual[0]>=shot.launch[0] && shot.visual[1]===shot.launch[1], JSON.stringify(shot))
        assert.ok(shot.velocity[0] > 0)
    }
    assert.equal(result.battle.shots[0].frame,9)
    await page.waitForFunction(() => window.piercingHit || !window.piercing.active)
    result.battle.hit = await page.evaluate(() => window.piercingHit)
    result.battle.transitions = await page.evaluate(() => window.transitions)
    assert.ok(result.battle.hit && result.battle.hit.after < result.battle.hit.before, JSON.stringify(result.battle))
    assert.ok(result.battle.sizes[3][1] > result.battle.sizes[0][1])
    await capture('boss-skeleton-archer')
    for (const key of ['zairon','skeleton_necromancer']) {
        result.battle[key] = await page.evaluate(async ({ key, name }) => {
            const { RNG } = await import('/src/game/tools/RNG.ts')
            const s = window.scene40
            const master = [...s.playerTeam.getChildren(), ...s.enemyTeam.getChildren()].find(c => c.name === key)
            master.target = (key === 'zairon' ? s.enemyTeam : s.playerTeam).getChildren()[0]
            const pick = RNG.weightedPick
            RNG.weightedPick = () => name
            try { master.castAbility() } finally { RNG.weightedPick = pick }
            const m = master.team.minions.getChildren().at(-1)
            // Keep both archers clear of their summoning circles and of the HUD.
            m.body.reset(key === 'zairon' ? 385 : 265, key === 'zairon' ? 565 : 180)
            m.update = () => {}
            return { texture: m.texture.key, tint: m.tintTopLeft }
        }, {key,name})
        assert.equal(result.battle[key].texture,name)
        if (key === 'zairon') assert.equal(result.battle[key].tint,0x6645aa)
        assert.deepEqual(await resources(), result.battle.resources)
    }
    await page.waitForFunction(() => [window.scene40.playerTeam, window.scene40.enemyTeam].every(team =>
        team.minions.getChildren().some(m => m.visible && m.active && m.texture.key === 'skeleton_archer')))
    await capture('summons-skeleton-archer')
}

async function newRound(mode, moving, shield = false) {
    await page.evaluate(mode => {
        localStorage.clear()
        localStorage.setItem('legacy-creature-visuals', JSON.stringify(mode === 'legacy' ? ['skeleton_archer'] : []))
    },mode)
    await page.reload(); await button('Nova Masmorra'); await ready()
    await page.evaluate(async ({moving,name,shield}) => {
        const { CharacterRegistry } = await import('/src/game/creature/CharacterRegistry.ts')
        const { MonsterRegistry } = await import('/src/game/creature/monsters/MonsterRegistry.ts')
        const s = window.scene40
        for (const team of [s.playerTeam,s.enemyTeam]) for (const c of [...team.getChildren()]) team.remove(c,true,true)
        const target = CharacterRegistry.create(shield ? 'edno' : 'dranho',s,'isolated')
        s.playerTeam.add(target); target.refreshStats()
        for (const [i,key] of (moving ? [name,name,'zombie','armored_skeleton'] : [name]).entries()) {
            const m = MonsterRegistry.create(key,s)
            if (i === 1 || shield) m.makeBoss(m.challengeRating * 4)
            s.enemyTeam.add(m); m.refreshStats()
            if (!moving) m.update = () => {}
        }
        if (!moving) target.update = () => {}
        s.requestStartRound()
    },{moving,name,shield})
    await page.waitForFunction(() => window.scene40.state === 'fighting')
}

async function vertical(mode) {
    await newRound(mode,false)
    const report = await page.evaluate(async () => {
        const s = window.scene40, [m] = s.enemyTeam.getChildren(), [t] = s.playerTeam.getChildren()
        const frame = () => new Promise(resolve => window.game40.events.once('postrender',resolve))
        m.body.reset(384,250); t.body.reset(384,490); m.target = t
        m.play('skeleton_archer-idle-down'); m.critChance = 0
        m.minDamageMultiplier = m.maxDamageMultiplier = 1
        t.health = t.maxHealth = 5000
        await frame()
        const r = { page:m.texture.source[0].width, target:[t.name,t.x,t.y], before:t.health, fx:[], path:[] }
        const pool = s.particleBursts, burst = pool.burst
        pool.burst = function(style,x,y,count) {
            const particles = burst.call(this,style,x,y,count)
            r.fx.push({style,x,y,particles})
            return particles
        }
        try {
            m.castAbility()
            const arrow = s.projectiles.getChildren().find(p => p.owner === m)
            r.launch = [arrow.startX,arrow.startY]
            for (let i=0;i<150 && arrow.active;i++) {
                await frame()
                if (arrow.active) r.path.push([arrow.x,arrow.y,arrow.body.x,arrow.body.y])
            }
            r.after = t.health
            r.text = s.children.list.filter(c=>c.visible && c.front?.text && Math.abs(c.x-t.x)<25 && Math.abs(c.y-t.y)<90).map(c=>c.front.text)
            r.bounds = [t.body.x,t.body.y,t.body.width,t.body.height]
            return r
        } finally { pool.burst = burst }
    })
    await capture(`vertical-${mode}`)
    assert.equal(report.page,result[mode].page)
    assert.ok(report.path.length && report.path.at(-1)[1]>report.launch[1])
    assert.ok(report.after < report.before)
    assert.deepEqual(report.text,[String(Math.round(report.before-report.after))])
    assert.ok(report.fx.some(f=>f.style==='blood' && f.x===report.target[1] && f.y===report.target[2] && f.particles>0))
    return report
}

async function interception(pointBlank = false, renderFirst = false) {
    await newRound('atlas',false,true)
    const { report, capture } = await page.evaluate(async ({pointBlank,renderFirst}) => {
        const { EdnoSpectralShield } = await import('/src/game/fx/EdnoSpectralShield.ts')
        const s = window.scene40, [boss] = s.enemyTeam.getChildren(), [edno] = s.playerTeam.getChildren()
        boss.body.reset(280,390); edno.body.reset(pointBlank ? 325 : 376,390)
        edno.facing = 'left'; boss.target = edno
        const shield = new EdnoSpectralShield(edno,1,()=>{})
        // The shield stays where it was cast. Keep Edno's own hitbox clear.
        edno.body.reset(376,390)
        const hit = s.onHitFx, land = boss.landAttack, world = s.physics.world
        const report = { scale:boss.scaleX, before:edno.health, flight:[], steps:0, copies:0 }
        let capture, arrow
        const step = () => { if (arrow && !report.block) report.steps++ }
        world.on('worldstep',step)
        boss.landAttack = function(...args) {
            land.apply(this,args)
            arrow = s.projectiles.getChildren().find(p=>p.owner===boss)
            report.launch = [arrow.startX, arrow.startY]
            report.visibleAtLaunch = arrow.visible
            report.frame = boss.anims.currentFrame.index
            // Exercise both orders: normal Arcade update, or one render before the first step.
            if (renderFirst) world.pause()
        }
        s.onHitFx = function(type,x,y,target) {
            const fx = hit.call(this,type,x,y,target)
            if (!target && arrow?.active) {
                report.block = { type, point:[x,y], visible:arrow.visible, image:[arrow.x,arrow.y], extraFx:!!fx }
            }
            return fx
        }
        try {
            boss.startAttack()
            for (let i=0;i<200 && !report.block;i++) {
                await new Promise(resolve=>window.game40.events.once('postrender',resolve))
                if (!arrow) continue
                const drawn = s.cameras.main.renderList
                report.copies += drawn.filter(c=>c!==arrow && c.texture?.key==='arrow').length
                if (drawn.includes(arrow)) {
                    report.flight.push([arrow.x,arrow.y])
                    capture = window.game40.canvas.toDataURL()
                }
                if (report.block) {
                    report.drawnAfterBlock = drawn.includes(arrow)
                    report.releaseDrawn = drawn.includes(boss) && boss.frame.name==='attacking1_right_4'
                    capture ??= window.game40.canvas.toDataURL()
                }
                if (renderFirst && world.isPaused) world.resume()
            }
            report.after = edno.health
            report.destroyed = arrow?.active === false
            return { report, capture }
        } finally {
            world.off('worldstep',step)
            if (renderFirst && world.isPaused) world.resume()
            boss.landAttack = land; s.onHitFx = hit; shield.cleanup()
        }
    },{pointBlank,renderFirst})
    assert.ok(report.scale>1 && report.visibleAtLaunch && report.block?.visible, JSON.stringify(report))
    assert.equal(report.frame,9)
    assert.equal(report.copies,0)
    assert.equal(report.drawnAfterBlock,false)
    assert.deepEqual(report.block.image,report.block.point)
    if (pointBlank) {
        // worldstep fires after overlap callbacks: no step completed before this block.
        assert.equal(report.steps,0,JSON.stringify(report))
        assert.ok(report.releaseDrawn,JSON.stringify(report))
        assert.deepEqual(report.block.point,report.launch)
        assert.deepEqual(report.flight,renderFirst ? [report.launch] : [])
    } else {
        assert.ok(report.steps>0)
        assert.deepEqual(report.flight.at(-1),report.block.point)
        assert.ok(report.block.point[0]>report.launch[0] && report.block.point[0]-report.launch[0]<64)
    }
    assert.ok(report.destroyed && report.before===report.after)
    const file = pointBlank ? (renderFirst ? 'shield-render-first' : 'shield-first-step') : 'shield-interception'
    writeFileSync(out(`${file}.webp`),await sharp(Buffer.from(capture.split(',')[1],'base64')).webp({lossless:true}).toBuffer())
    return report
}

async function movement() {
    await newRound('atlas',true)
    const rows = await page.evaluate(async () => {
        const s = window.scene40, enemies = s.enemyTeam.getChildren(), [target] = s.playerTeam.getChildren()
        // Short range in this fixture forces a row change before either archer
        // stops to shoot. All creatures run their own normal update.
        target.body.reset(384,530); target.maxHealth = target.health = 100000
        target.stopMoving(); target.moveLocked = true; target.attackLocked = true
        enemies.forEach((u,i)=>{
            u.body.reset([300,468,160,608][i],275)
            if (i<2) u.attackRange = 2
        })
        const records = enemies.slice(0,2).map(m=>({scale:m.scaleX, checks:0, maxError:0, samples:[]}))
        for(let i=0;i<400 && s.state==='fighting';i++) {
            await new Promise(resolve=>window.game40.events.once('postrender',resolve))
            for(const [j,r] of records.entries()) {
                const m=enemies[j], b=m.body, row=s.grid.worldToCell(m.x,m.y)?.row
                const geometry=[m.originX,m.originY,m.width,m.height,b.width,b.height,b.offset.x,b.offset.y]
                if (!r.geometry) r.geometry=geometry
                if (JSON.stringify(geometry)!==JSON.stringify(r.geometry)) throw Error(JSON.stringify([r.geometry,geometry,m.frame.name]))
                // After Arcade postUpdate the sprite has already received the body delta.
                const body = [b.x-m.x,b.y-m.y]
                const expected = [(b.offset.x-m.originX*m.width)*m.scaleX,(b.offset.y-m.originY*m.height)*m.scaleY]
                const error = Math.hypot(body[0]-expected[0],body[1]-expected[1])
                if (!(error<=0.01)) throw Error(JSON.stringify({frame:m.frame.name,body,expected,error}))
                r.checks++
                r.maxError=Math.max(r.maxError,error)
                const prev=r.samples.at(-1)
                if (row !== undefined && prev?.row === row && row !== m.depth) throw Error(`Stale depth ${m.depth} in row ${row}`)
                if (prev?.frame!==m.frame.name || prev.row!==row || prev.depth!==m.depth) r.samples.push({frame:m.frame.name,y:m.y,row,depth:m.depth,body})
            }
            if(records.every(r=>r.samples.some(a=>a.frame.startsWith('attacking1_') && a.frame.endsWith('_5')))) break
        }
        return records
    })
    await capture('moving-archers')
    assert.ok(rows[1].scale > rows[0].scale)
    for(const r of rows) {
        assert.deepEqual(r.geometry.slice(0,4),result.atlas.geometry.slice(0,4))
        assert.deepEqual(r.geometry.slice(4),[64*r.scale,64*r.scale,0,0])
        const walk=r.samples.filter(a=>a.frame.startsWith('walking_') && a.row!==undefined && a.depth===a.row)
        assert.ok(new Set(walk.map(a=>a.row)).size>=2, JSON.stringify(r))
        assert.ok(r.samples.some(a=>a.frame.startsWith('attacking') && a.frame.endsWith('_4') && a.depth===a.row))
    }
    return rows
}

try {
    if (process.env.GF_BATTLE_ONLY) {
        const previous = JSON.parse(readFileSync(out('skeleton-archer-check.json')))
        assert.equal(previous.browser, browser.version())
        assert.ok(previous.atlas && previous.legacy)
        Object.assign(result, previous)
    } else {
        await preview(name); await preview('pilotos')
    }
    await page.goto('/'); await button('Nova Masmorra'); await ready()
    if (!process.env.GF_BATTLE_ONLY) {
        await loads()
        await reversal()
    }
    writeFileSync(out('skeleton-archer-check.json'), JSON.stringify(result,null,2) + '\n')
    result.pointBlank = { physicsFirst:await interception(true), renderFirst:await interception(true,true) }
    result.interception = await interception()
    result.movement = await movement()
    await page.evaluate(()=>localStorage.clear()); await page.reload(); await button('Nova Masmorra'); await ready()
    await battle()
    result.vertical = { legacy:await vertical('legacy'), atlas:await vertical('atlas') }
    for(const key of ['before','after','target','launch','text','fx']) assert.deepEqual(result.vertical.legacy[key],result.vertical.atlas[key])
    assert.deepEqual(result.errors, [])
    writeFileSync(out('skeleton-archer-check.json'), JSON.stringify(result,null,2) + '\n')
} finally { await browser.close() }
