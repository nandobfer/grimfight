// Run with Playwright against pnpm dev-nolog (GRI-36 probe method).
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
const base = process.env.GF_URL ?? 'http://127.0.0.1:7185/'
const out = process.env.GF_OUT ?? '.'
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 1760, height: 1080 } })
page.setDefaultTimeout(90000)
const fightOnly = process.argv.includes('--fight-only')
const report = fightOnly ? JSON.parse(readFileSync(`${out}/edno-check.json`)) : { browser: browser.version(), errors: [] }
page.on('pageerror', e => report.errors.push(e.message))
page.on('response', r => { if (r.status() >= 400) report.errors.push(r.url()) })
page.on('console', m => { if (/missing.*(animation|texture|frame)|already in use|failed to process/i.test(m.text())) report.errors.push(m.text()) })
await page.addInitScript(() => {
    const games = []
    Object.defineProperty(Object.prototype, 'removeCanvas', { configurable: true, set(value) {
        Object.defineProperty(this, 'removeCanvas', { value, writable: true, configurable: true })
        if (this.anims && this.textures && this.scene) games.push(this)
    } })
    Object.defineProperty(window, 'gf', { get: () => games.filter(g => g.canvas?.isConnected).at(-1) })
})
const click = name => page.getByRole('button', { name, exact: true }).click()
const save = (name, data) => writeFileSync(`${out}/${name}.png`, Buffer.from(data.split(',')[1], 'base64'))
const canvas = async name => save(name, await page.evaluate(() => new Promise(resolve => gf.events.once('postrender', () => resolve(gf.canvas.toDataURL())))))
const hash = async url => createHash('sha256').update(new Uint8Array(await (await fetch(url)).arrayBuffer())).digest('hex')

async function preview(name) {
    await page.goto(`${base}preview/creature-${name}`, { waitUntil: 'domcontentloaded' })
    const sprites = () => page.evaluate(() => gf.scene.getScenes(true)[0].children.list.filter(s => s.anims?.currentAnim).map(s => ({
        texture: s.texture.key, key: s.anims.currentAnim.key, frame: s.anims.currentFrame.index, paused: s.anims.isPaused,
        loaded: s.anims.currentAnim.frames.every(f => s.texture.has(f.textureFrame)),
    })))
    for (const scale of name === 'edno' ? [1, 2, 4] : [1]) {
        await click(scale === 1 ? '1x (escala real)' : `${scale}x`)
        await page.waitForFunction(z => {
            const scene = window.gf?.scene.getScenes(true)[0]
            return scene?.sys.settings.key.endsWith(`-${z}`) && scene.children.list.some(s => s.anims?.currentAnim)
        }, scale)
        await click('Alinhar no início')
        const first = await sprites()
        assert(first.every(s => s.paused && s.loaded && s.frame === 1))
        assert.equal(first.filter(s => s.texture.endsWith('-edno')).length, name === 'edno' ? 40 : 20)
        await canvas(`preview-${name}-${scale}x`)
        if (name !== 'edno') return { count: first.length, textures: [...new Set(first.map(s => s.texture))] }
        await click('Próximo quadro')
        assert((await sprites()).some(s => s.frame === 2))
        if (scale === 2) await canvas('preview-edno-stepped')
        await click('Quadro anterior')
        assert((await sprites()).every(s => s.frame === 1))
        await click('Ir ao impacto')
        const hits = (await sprites()).filter(s => s.key.includes('attacking'))
        assert.equal(hits.length, 16)
        for (const hit of hits) assert.equal(hit.frame, hit.key.includes('attacking1') ? 5 : 4)
        if (scale === 2) await canvas('preview-edno-impact')
        report.impacts = hits
    }
}

async function loadProbe() {
    const result = await page.evaluate(async () => {
        const { migratedCreatureVisual } = await import('/src/game/creature/visual/migratedCreatureVisual.ts')
        const result = {}
        for (const mode of ['legacy', 'atlas']) {
            const samples = []
            for (let i = 0; i < 7; i++) {
                const id = `probe-${mode}-${i}`
                const scene = gf.scene.add(id, {}, true)
                scene.load.setPath('assets')
                const wrap = fn => (key, ...urls) => scene.load[fn](`${id}:${key}`, ...urls.map(u => typeof u === 'string' ? `${u}?probe=${id}` : u))
                migratedCreatureVisual('edno', new Set(mode === 'legacy' ? ['edno'] : [])).preload({ load: { atlas: wrap('atlas'), json: wrap('json'), spritesheet: wrap('spritesheet') } })
                const start = performance.now()
                await new Promise((resolve, reject) => {
                    scene.load.once('complete', () => resolve())
                    scene.load.once('loaderror', f => reject(Error(f.key)))
                    scene.load.start()
                })
                samples.push(Math.round(performance.now() - start))
                if (!gf.textures.exists(`${id}:edno`)) throw Error('missing texture')
                const key = `${id}:edno-atlas-data`
                if (mode === 'atlas' && Object.keys(scene.cache.json.get(key).animations).length !== 20) throw Error('missing animations')
                gf.textures.remove(`${id}:edno`)
                scene.cache.json.remove(key)
                gf.scene.remove(id)
            }
            result[mode] = { samples, medianMs: [...samples].sort((a,b) => a-b)[3] }
        }
        return result
    })
    result.measuredAt = new Date().toISOString()
    result.atlasSha256 = {}
    for (const ext of ['png','json']) result.atlasSha256[ext] = await hash(`${base}assets/spritesheets/characters/edno.${ext}`)
    return result
}

async function ready(button) {
    await click(button)
    await page.waitForFunction(() => window.gf?.scene.getScene('Game')?.playerTeam?.getChildren().length)
}

async function setup() {
    return page.evaluate(async () => {
        const { CharacterRegistry } = await import('/src/game/creature/CharacterRegistry.ts')
        const { MonsterRegistry } = await import('/src/game/creature/monsters/MonsterRegistry.ts')
        const s = gf.scene.getScene('Game')
        const counts = () => [gf.textures.getTextureKeys().filter(k => k === 'edno').length, [...gf.anims.anims.keys()].filter(k => k.startsWith('edno-')).length]
        const resources = []
        for (const [team, names] of [[s.playerTeam, ['edno','edno','iago','nala']], [s.enemyTeam, ['zombie','skeleton','slime']]]) {
            for (const u of [...team.getChildren()]) team.remove(u, true, true)
            for (const [i, name] of names.entries()) {
                const player = team === s.playerTeam
                const u = player ? CharacterRegistry.create(name, s, `gri85-${i}`) : MonsterRegistry.create(name, s)
                team.add(u)
                u.refreshStats()
                u.body.reset(s.scale.width*(.35+i*.09), s.scale.height*(player ? .62 : .4))
                u.updateDepth()
                if (name === 'edno') resources.push(counts())
            }
        }
        return resources
    })
}

async function snapshot(mode) {
    const state = await page.evaluate(() => {
        const s = gf.scene.getScene('Game')
        const { width, height } = gf.textures.get('edno').source[0]
        return { texture: [width,height], choice: localStorage.getItem('legacy-creature-visuals'), run: {
            team: s.playerTeam.getChildren().map(u => u.getDto()).sort((a,b) => a.id.localeCompare(b.id)), floor: s.floor,
            lives: s.playerLives, gold: s.playerGold, bench: localStorage.getItem('bench'), store: localStorage.getItem('store'),
        } }
    })
    await page.screenshot({ path: `${out}/reversal-${mode}.png` })
    await click('Open menu')
    await click('Histórico')
    await page.getByRole('tab', {name:/Runs/}).click()
    const dialog = page.getByRole('dialog')
    const avatar = await dialog.locator('img[src*="/portraits/edno"]').first().evaluate(async img => {
        await img.decode()
        const { width, height } = img.getBoundingClientRect()
        return { src: img.getAttribute('src'), complete: img.complete, natural: [img.naturalWidth,img.naturalHeight], rendered: [width,height] }
    })
    assert(avatar.src.endsWith(mode === 'legacy' ? '/edno.webp' : '/edno-rig.webp') && avatar.complete)
    assert.deepEqual(avatar.natural, [64,64])
    avatar.sha256 = await hash(new URL(avatar.src, page.url()))
    await dialog.screenshot({ path: `${out}/history-${mode}.png` })
    await click('Fechar histórico')
    await click('Fechar Menu')
    return { ...state, avatar }
}

async function switchVisual() {
    await click('Open debug menu')
    await page.getByLabel('edno (SVG)', {exact:true}).click()
    await Promise.all([page.waitForEvent('domcontentloaded'), click('aplicar e recarregar')])
    await ready('Continuar')
}

async function fight(mode) {
    await setup()
    const result = await page.evaluate(async () => {
        const { Projectile } = await import('/src/game/objects/Projectile/Projectile.ts')
        const { EDNO_SHIELD_FRONT_DISTANCE, EDNO_SHIELD_WIDTH, EDNO_AEGIS_DURATION_MS, EDNO_DIE_FACES } = await import('/src/game/creature/classes/EdnoAegis.ts')
        const s = gf.scene.getScene('Game')
        const u = s.playerTeam.getChildren()[0]
        const enemy = s.enemyTeam.getChildren()[0]
        const dt = 1000 / 60
        gf.loop.sleep()
        let time = s.time.now
        const guards = s.playerTeam.getChildren().filter(c => c.constructor === u.constructor)
        const geometry = c => [c.originX,c.originY,c.body.sourceWidth,c.body.sourceHeight,c.body.offset.x,c.body.offset.y]
        const tracking = guards.map(c => ({id:c.id, geometry:geometry(c), samples:0, rows:[], actions:{}}))
        const row = c => s.grid.worldToCell(c.x,c.y)?.row
        const step = () => {
            const before = guards.map(row)
            gf.headlessStep(time += dt, dt)
            guards.forEach((c,i) => {
                if (!c.active) return
                const log = tracking[i], current = row(c), body = c.body
                if (geometry(c).join() !== '0.5,0.75,64,64,0,0' ||
                    Math.abs(body.x - (c.x - c.displayOriginX * c.scaleX)) > .01 ||
                    Math.abs(body.y - (c.y - c.displayOriginY * c.scaleY)) > .01) throw Error(`body drift ${c.id} ${c.anims.currentAnim.key} ${body.x},${body.y} vs ${c.x},${c.y}`)
                const action = c.anims.currentAnim.key.split('-')[1]
                log.actions[action] = (log.actions[action] ?? 0) + 1
                log.samples++
                // Arcade may finish crossing a cell after updateDepth; only that step admits the previous row.
                if (current === undefined || (c.depth !== current && c.depth !== before[i])) throw Error(`depth ${c.id}: ${before[i]} -> ${current}, got ${c.depth}`)
                if (log.rows.at(-1)?.row !== current || log.rows.at(-1)?.depth !== c.depth)
                    log.rows.push({step:log.samples,row:current,depth:c.depth})
            })
        }
        const capture = () => { gf.step(time, 0); return gf.canvas.toDataURL() }
        const casts = []
        const attacks = []
        let mixed, casting, aegis
        try {
            s.requestStartRound()
            // Real decision loop before the isolated tests: grant mana as the
            // second Edno advances, leaving movement and attacks enabled.
            step()
            const free = s.playerTeam.getChildren().find(c => c.constructor === u.constructor && c !== u)
            free.gainMana(free.maxMana)
            const initial = free.anims.currentAnim.key
            if (!initial.includes('-casting-') || !free.aegis || free.attackLocked || free.moveLocked) throw Error('free cast not started')
            const freeCast = { frames: [], ticks: 0 }
            while (freeCast.ticks < 60 && free.anims.isPlaying && free.anims.currentAnim.key === initial) {
                freeCast.frames.push(free.anims.currentFrame.index)
                step()
                freeCast.ticks++
            }
            freeCast.next = free.anims.currentAnim.key.split('-')[1]
            freeCast.shieldActive = !!free.aegis
            for (let i=0; i<90; i++) step()
            mixed = capture()
            for (const log of tracking) if (new Set(log.rows.map(r=>r.row)).size < 2 || !log.actions.walking) throw Error(`no traversal: ${JSON.stringify(log)}`)
            if (s.state !== 'fighting') throw Error('no fight')
            for (const unit of [...s.playerTeam.getChildren(), ...s.enemyTeam.getChildren()]) {
                unit.attackLocked = unit.moveLocked = true
                unit.stopMoving()
                unit.mana = 0
            }
            // Drain any previous attacks, projectiles and the second guard's free cast.
            for (let i=0; i<Math.ceil(EDNO_AEGIS_DURATION_MS/dt)+2; i++) step()
            u.target = enemy
            const variant = u.getAttackingAnimation
            const numbers = () => s.children.list.filter(c => c.visible && c.front && c.back)
            for (const action of ['attacking1','attacking2']) {
                u.getAttackingAnimation = () => action
                const hp = enemy.health, visible = new Set(numbers())
                const burst = s.particleBursts.burst
                let blood = false
                s.particleBursts.burst = function(style,x,y,count) {
                    const before = this.aliveParticles
                    const result = burst.call(this,style,x,y,count)
                    if (style === 'blood' && x === enemy.x && y === enemy.y && this.aliveParticles > before) blood = true
                    return result
                }
                const onHit = target => {
                    const damage = hp - enemy.health
                    const text = numbers().find(c => !visible.has(c) && Math.abs(c.x-enemy.x)<=2 && c.y===enemy.y-18 && c.front.text===String(Math.round(damage)))
                    if (target !== enemy || !(damage > 0) || !text || !blood) throw Error(`missing impact ${action}: ${damage}, text=${!!text}, blood=${blood}`)
                    attacks.push({action,frame:u.anims.currentFrame.index,target:target.name,damage,text:text.front.text,blood})
                }
                u.on('afterAttack',onHit)
                u.attackLocked = false
                u.startAttack()
                u.attackLocked = true
                for (let i=0; i<180 && u.attacking; i++) step()
                u.off('afterAttack',onHit)
                s.particleBursts.burst = burst
            }
            u.getAttackingAnimation = variant
            // Clear the four firing lanes around the stationary guard.
            u.body.reset(s.scale.width/2,s.scale.height/2)
            u.updateDepth()
            s.playerTeam.getChildren().slice(1).forEach((ally,i) => {
                const cell = s.grid.cellToCenter(s.grid.cols-1,i)
                ally.body.reset(cell.x,cell.y)
                ally.updateDepth()
            })
            step()
            const roll = u.rollDestiny
            let expired = true
            for (const [direction,dx,dy] of [['up',0,-1],['left',-1,0],['right',1,0],['down',0,1]]) {
                // Aim through the outer third of the barrier at a teammate behind it.
                // Neither the caster's body nor his temporary HP can absorb this shot.
                const lane = EDNO_SHIELD_WIDTH / 3
                free.body.reset(u.x - dy*lane - dx*64, u.y + dx*lane - dy*64)
                free.updateDepth()
                free.mana = 0
                step()
                u.facing = direction
                u.rollDestiny = () => dx ? 1 : EDNO_DIE_FACES
                u.castAbility()
                const barrier = u.aegis
                const first = barrier.shieldCenters[0]
                if (first.x !== u.x + dx*EDNO_SHIELD_FRONT_DISTANCE || first.y !== u.y + dy*EDNO_SHIELD_FRONT_DISTANCE) throw Error('displaced shield')
                const key = u.anims.currentAnim.key
                const frames = new Set()
                const x = u.x - dy*lane + dx*120, y = u.y + dx*lane + dy*120
                function fire() {
                    const probe = new Projectile(s,x,y,enemy,'__WHITE','normal')
                    const result = {hit:null,atBarrier:false,destroyed:false}
                    const hit = probe.onHit
                    probe.onHit = target => {
                        result.hit = target.id
                        return hit.call(probe,target)
                    }
                    probe.once('destroy', () => {
                        result.destroyed = true
                        if (barrier.hitbox.active) result.atBarrier = s.physics.world.intersects(probe.body,barrier.hitbox.body)
                    })
                    probe.fireAtAngle(Math.atan2(-dy,-dx),x,y)
                    return result
                }
                const hp = free.health, shield = free.shield, protectedShot = fire()
                let ticks = 0
                while (ticks < 60 && u.anims.isPlaying && u.anims.currentAnim.key === key) {
                    frames.add(u.anims.currentFrame.index)
                    if (ticks === 12 && direction === 'down') casting = capture()
                    if (ticks === 10 && direction === 'up') aegis = capture()
                    step()
                    ticks++
                }
                protectedShot.damage = hp-free.health
                protectedShot.absorbed = shield-free.shield
                const blocked = protectedShot.destroyed && protectedShot.atBarrier && protectedShot.hit === null && protectedShot.damage === 0 && protectedShot.absorbed === 0
                if (!blocked) throw Error(`${direction}: ${JSON.stringify(protectedShot)}`)
                for (let i=0; i<Math.ceil(EDNO_AEGIS_DURATION_MS/dt)+2 && barrier.hitbox.active; i++) step()
                expired &&= !barrier.graphic.active && !barrier.hitbox.active
                const before = free.health, control = fire()
                for (let i=0;i<60 && !control.destroyed;i++) step()
                if (!control.destroyed || control.hit !== free.id || !(before > free.health)) throw Error(`${direction} control: ${JSON.stringify(control)}`)
                casts.push({ direction, key, frames:[...frames], ticks, count:barrier.shieldCenters.length, blocked, protectedShot, control, controlDamage:before-free.health })
            }
            u.rollDestiny = roll
            return { mixed, casting, aegis, attacks, casts, freeCast, expired, tracking }
        } finally { gf.loop.wake() }
    })
    const { mixed, casting, aegis, ...data } = result
    for (const [key,image] of Object.entries({mixed,casting,aegis})) if (image) save(`${mode}-${key}`,image)
    report[`${mode}Fight`] = data
    console.log(mode, data)
}

async function checkVisuals() {
    console.log('Previews')
    await preview('edno')
    report.pilots = await preview('pilotos')
    await page.goto(base)
    await page.evaluate(() => localStorage.setItem('gamerecords', JSON.stringify([{ finishedAt: Date.now(), floor: 12, comp: [{ name: 'edno', id: 'gri85-record', level: 1, items: [] }], traits: [] }])))
    await page.reload()
    await ready('Nova Masmorra')
    console.log('Load')
    report.load = await loadProbe()
    report.resources = await setup()
    assert.deepEqual(report.resources, [[1,20],[1,20]])
    console.log('Debug')
    report.atlas = await snapshot('atlas')
    await switchVisual()
    report.legacy = await snapshot('legacy')
    await switchVisual()
    report.restored = await snapshot('restored')
    assert.deepEqual(report.legacy.run, report.atlas.run)
    assert.deepEqual(report.restored.run, report.atlas.run)
    assert.deepEqual(report.legacy.texture,[576,1280])
    assert.deepEqual(report.restored.texture, report.atlas.texture)
    assert.notEqual(report.legacy.avatar.sha256,report.atlas.avatar.sha256)
    assert.equal(report.restored.avatar.sha256,report.atlas.avatar.sha256)
}

try {
    if (fightOnly) {
        await page.goto(base)
        await ready('Nova Masmorra')
    } else {
        await checkVisuals()
    }
    report.loadRows = ['legacy','atlas'].map(visual => ({ creature:'edno', visual, ...report.load[visual],
        files: visual === 'atlas' ? Object.fromEntries(Object.entries(report.load.atlasSha256).map(([ext,sha]) => [`spritesheets/characters/edno.${ext}`,sha])) : undefined }))
    writeFileSync(`${out}/edno-check.json`, JSON.stringify(report,null,2)+'\n')
    await fight('atlas')
    await page.reload()
    await ready('Continuar')
    await switchVisual()
    await fight('legacy')
    assert.deepEqual(report.atlasFight.freeCast, report.legacyFight.freeCast)
    for (const battle of [report.atlasFight,report.legacyFight]) {
      assert.deepEqual(battle.attacks.map(a=>[a.action,a.frame]), [['attacking1',5],['attacking2',4]])
      assert.equal(battle.tracking.length,2)
      assert(battle.expired && battle.freeCast.shieldActive)
      for (const cast of battle.casts) {
        assert(cast.blocked && cast.key === `edno-casting-${cast.direction}`)
        assert.deepEqual(cast.frames,[1,2,3,4,5,6,7])
        assert(Math.abs(cast.ticks - 30) <= 1)
      }
    }
    assert.deepEqual(report.errors, [])
} catch (e) {
    console.error(e,report.errors)
    await page.screenshot({path:`${out}/failure.png`}).catch(() => {})
    process.exitCode = 1
} finally {
    writeFileSync(`${out}/edno-check.json`, JSON.stringify(report,null,2)+'\n')
    await browser.close()
}
