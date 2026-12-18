// GRI-41. Browser probes run in an isolated context. No game-side instrumentation.
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { rigAtlasPaths } from '../../../src/game/creature/visual/CreatureVisualMigration.ts'
const { chromium } = createRequire(import.meta.url)('playwright')
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ baseURL: process.env.GF_URL || 'http://127.0.0.1:7141', viewport: { width: 1600, height: 1050 } })
page.setDefaultTimeout(90000)
const out = file => new URL(file, import.meta.url)
const name = 'skeleton_assassin'
const report = { browser: browser.version(), errors: [], preview: {}, battle: {}, load: [] }
page.on('pageerror', e => { console.error(e); report.errors.push(String(e)) })
page.on('console', m => {
    if (['warning','error'].includes(m.type()) && /missing|texture|atlas|failed to process/i.test(m.text())) report.errors.push(m.text())
})
await page.addInitScript(() => {
    const games = []
    Object.defineProperty(Object.prototype, 'removeCanvas', { configurable: true, set(value) {
        Object.defineProperty(this, 'removeCanvas', { value, writable: true, configurable: true })
        if (this.scene && this.textures && this.anims) games.push(this)
    } })
    Object.defineProperty(window, 'game41', { get: () => games.findLast(g => g.canvas?.isConnected) })
    Object.defineProperty(window, 'scene41', { get: () => window.game41?.scene.getScenes(true)[0] })
})
const button = label => page.getByRole('button', { name: label, exact: true }).click()
async function capture(label, pixels = null) {
    const image = sharp(pixels ? Buffer.from(pixels.split(',')[1], 'base64') : await page.locator('canvas').first().screenshot())
    if (label.startsWith('preview-pilotos')) image.extract({left:0, top:0, width:960, height:1040})
    await image.webp({lossless:true}).toFile(out(label+'.webp').pathname)
    console.log(label)
}
async function preview() {
    for (const view of [name,'pilotos']) {
        await page.goto(`/preview/creature-${view}`)
        const wait = zoom => page.waitForFunction(z => window.scene41?.children.list.some(s => s.type === 'Sprite' && s.scaleX === z && s.anims.currentAnim?.key.includes('atlas-skeleton_assassin-')), zoom)
        const frames = () => page.evaluate(() => window.scene41.children.list.filter(s => s.type === 'Sprite' && s.anims.currentAnim?.key.includes('-skeleton_assassin-')).map(s => ({ key: s.anims.currentAnim.key, index: s.anims.currentFrame.index, paused: s.anims.isPaused })))
        await button('1x (escala real)'); await wait(1)
        await button('Alinhar no início')
        const initial = await frames()
        assert.equal(initial.length, view === name ? 36 : 20)
        assert.ok(initial.every(f => f.index === 1))
        report.preview[view] = { count: initial.length }
        const pilots = async label => capture('preview-pilotos-'+label, await page.evaluate(() => {
            const scene = window.scene41
            const target = scene.children.list.find(s => s.type === 'Sprite' && s.texture.key.endsWith('atlas-skeleton_assassin'))
            scene.cameras.main.setScroll(target.x - 480, 0)
            return new Promise(resolve => window.game41.events.once('postrender', () => resolve(window.game41.canvas.toDataURL())))
        }))
        if (view === 'pilotos') await pilots('1x')
        else {
            await capture('preview-skeleton-assassin-1x')
            await button('2x'); await wait(2); await button('Alinhar no início')
            await button('Próximo quadro'); await button('Próximo quadro'); await button('Quadro anterior')
            assert.ok((await frames()).filter(f => f.key.includes('walking')).every(f => f.paused && f.index === 2))
            await capture('preview-skeleton-assassin-stepped')
        }
        await button('Ir ao impacto')
        const hits = (await frames()).filter(f => f.key.includes('attacking'))
        assert.equal(hits.length, view === name ? 16 : 8)
        assert.ok(hits.every(f => f.index === 5))
        report.preview[view].hits = hits
        if (view === 'pilotos') await pilots('impact')
        else await capture('preview-skeleton-assassin-impact')
    }
}

async function loads() {
    const rows = await page.evaluate(async name => {
        const { migratedCreatureVisual } = await import('/src/game/creature/visual/migratedCreatureVisual.ts')
        const game = window.game41
        const samples = { legacy: [], atlas: [] }
        for (let i=0; i<7; i++) for (const mode of ['legacy','atlas']) {
            const id = `probe-${i}-${mode}`
            const scene = game.scene.add(id, {}, true)
            scene.load.setPath('assets')
            const visual = migratedCreatureVisual(name, new Set(mode === 'legacy' ? [name] : []))
            const fresh = url => `${url}${url.includes('?') ? '&' : '?'}probe=${i}-${Date.now()}`
            const start = performance.now()
            visual.preload({ load: {
                spritesheet: (_, png, config) => scene.load.spritesheet(id, fresh(png), config),
                atlas: (_, png, json) => scene.load.atlas(id, fresh(png), fresh(json)),
                json: (_, json) => scene.load.json(`${id}-data`, fresh(json)),
            } })
            await new Promise(resolve => { scene.load.once('complete', resolve); scene.load.start() })
            const ms = performance.now() - start
            if (!game.textures.exists(id) || (mode === 'atlas' && !scene.cache.json.get(`${id}-data`)?.animations)) throw Error(id)
            samples[mode].push(+ms.toFixed(2))
            game.textures.remove(id); scene.cache.json.remove(`${id}-data`); game.scene.remove(id)
        }
        return samples
    },name)
    for (const [visual,samples] of Object.entries(rows)) {
        const files = {}
        const {texturePath,atlasPath,legacyPath} = rigAtlasPaths({name,kind:'monster',legacy:'lpc'})
        for (const file of visual === 'atlas' ? [texturePath,atlasPath] : [legacyPath]) {
            files[file] = createHash('sha256').update(readFileSync('public/assets/'+file)).digest('hex')
        }
        report.load.push({ creature:name, visual, samples, medianMs:[...samples].sort((a,b)=>a-b)[3], files })
    }
    report.measuredAt = new Date().toISOString()
    console.log(report.load)
}
async function ready(label) {
    await button(label)
    await page.waitForFunction(() => window.scene41?.sys.settings.key === 'Game' && window.scene41.canPrepare())
}
async function reversal() {
    const snapshot = () => page.evaluate(() => {
        const s = window.scene41
        return { floor:s.floor, gold:s.playerGold, lives:s.playerLives, team:s.playerTeam.getChildren().map(c=>c.id), store:JSON.parse(localStorage.store).map(slot=>slot?.character?.id), bench:localStorage.bench }
    })
    for (const mode of ['legacy','atlas']) {
        report[mode+'Before'] = await snapshot()
        await button('Open debug menu')
        await page.getByLabel('skeleton_assassin (LPC)', {exact:true}).click()
        await Promise.all([page.waitForEvent('load'), button('aplicar e recarregar')])
        await ready('Continuar')
        report[mode] = await snapshot()
        assert.deepEqual(report[mode], report[mode+'Before'])
        assert.deepEqual(await page.evaluate(name => [name,'skeleton'].map(n => window.game41.textures.get(n).has('idle_down_0')),name), [mode==='atlas',true])
        if (mode === 'legacy') await combat(mode)
    }
    await combat('atlas')
}

async function combat(mode) {
    const data = report.battle[mode] = await page.evaluate(async name => {
        const { CharacterRegistry } = await import('/src/game/creature/CharacterRegistry.ts')
        const { MonsterRegistry } = await import('/src/game/creature/monsters/MonsterRegistry.ts')
        const { RNG } = await import('/src/game/tools/RNG.ts')
        const s = window.scene41, game = window.game41
        const resources = () => ({ textures:game.textures.getTextureKeys().filter(k=>k===name || k.startsWith(name+'-')).length,
            animations:game.anims.anims.keys().filter(k=>k.startsWith(name+'-')).length })
        const describe = c => ({ name:c.name, texture:c.texture.key, frame:c.frame.name, scale:c.scaleX, tint:c.tintTopLeft,
            origin:[c.originX,c.originY], body:[c.body.sourceWidth,c.body.sourceHeight,c.body.offset.x,c.body.offset.y] })
        const place = (team,c,x,y) => {
            team.add(c); c.refreshStats(); c.teleportTo(s.scale.width*x,s.scale.height*y)
            return c
        }
        // The debug reload saves this controlled roster too. Snapshot it before the second toggle.
        for (const team of [s.playerTeam,s.enemyTeam]) for (const c of [...team.getChildren()]) team.remove(c,true,true)
        const [target,zairon] = ['arthas','zairon','iago'].map((n,i)=>place(s.playerTeam,CharacterRegistry.create(n,s,'probe'+i),.28+.2*i,.66))
        const unit = place(s.enemyTeam,MonsterRegistry.create(name,s),.67,.28)
        const before = resources(), initial = describe(unit)
        const [necro] = ['skeleton_necromancer','skeleton','zombie',name].map((n,i)=>place(s.enemyTeam,MonsterRegistry.create(n,s),.24+.1*i,.32))
        const boss = MonsterRegistry.create(name,s)
        boss.makeBoss(unit.challengeRating*4)
        place(s.enemyTeam,boss,.52,.21)
        const summons = []
        const pick = RNG.weightedPick
        try {
            RNG.weightedPick = () => name
            for (const master of [zairon,necro]) {
                master.target = master === zairon ? unit : target
                for (let i=0;i<2;i++) master.castAbility()
                for (const c of master.team.minions.getChildren()) summons.push({ by:master.name,...describe(c) })
            }
        } finally { RNG.weightedPick = pick }
        window.probe41 = { unit, target, boss, zairon, necro, resources }
        return { before, initial, summons, boss:describe(boss), after:resources() }
    },name)
    assert.deepEqual(data.before,{textures:1,animations:mode==='atlas'?20:16})
    assert.deepEqual(data.before,data.after)
    assert.equal(data.summons.length,4)
    for (const c of [data.initial,data.boss,...data.summons]) {
        assert.equal(c.texture,name); assert.deepEqual(c.origin,[.5,.75]); assert.deepEqual(c.body,[64,64,0,0])
        if (c.by==='zairon') assert.equal(c.tint,0x6645aa)
    }
    assert.ok(data.boss.scale>data.initial.scale)
    await capture('reversal-'+mode)
    if (mode==='legacy') return
    for (const [key,file] of [['boss','boss'],['zairon','summons-zairon'],['necro','summons-necromancer']]) {
        await page.evaluate(key => { window.scene41.cameras.main.setZoom(2).centerOn(window.probe41[key].x,window.probe41[key].y) },key)
        await capture(file)
    }
    await page.evaluate(() => {
        const s = window.scene41, {unit} = window.probe41
        s.cameras.main.setZoom(1).centerOn(s.scale.width/2,s.scale.height/2)
        const units = [s.playerTeam,s.enemyTeam,s.playerTeam.minions,s.enemyTeam.minions].flatMap(team=>team.getChildren())
        const updates = units.map(c=>c.update)
        window.probe41.release = () => units.forEach((c,i)=>c.update=updates[i])
        for (const c of units) c.update=()=>c.updateCharUi()
        s.requestStartRound()
    })
    await page.waitForFunction(() => window.scene41.state==='fighting')
    await page.evaluate(() => {
        const s = window.scene41, {unit} = window.probe41
        s.tweens.timeScale = .1
        unit.teleportTo(s.scale.width*.7,s.scale.height*.32)
        const target = unit.getFartestEnemy()
        const end = {x:target.x+55,y:target.y}
        const pos = () => ({x:unit.x,y:unit.y})
        const dash = window.probe41.dash = {start:pos(),end,hits:[],target:target.name}
        const original = target.randomPointAround
        window.probe41.restore = () => {target.randomPointAround = original; target.takeDamage = damage}
        const damage = target.takeDamage.bind(target)
        target.randomPointAround = () => end
        target.takeDamage = (...args) => {
            dash.hits.push({ ...pos(), ability:args[5] })
            return damage(...args)
        }
    })
    await capture('shadow-strike-start')
    const shots = await page.evaluate(async () => {
        const {unit,dash,restore}=window.probe41
        const game=window.game41
        let middle
        unit.castAbility()
        for(let i=0;i<240;i++) {
            await new Promise(resolve=>game.events.once('postrender',resolve))
            if (dash.hits.length) {
                restore()
                return {dash,middle,hit:game.canvas.toDataURL()}
            }
            const fraction=(unit.y-dash.start.y)/(dash.end.y-dash.start.y)
            if(!middle && fraction>.25 && fraction<.85) {
                dash.middle={x:unit.x,y:unit.y,hits:dash.hits.length}
                middle=game.canvas.toDataURL()
            }
        }
        throw Error(JSON.stringify({dash,x:unit.x,y:unit.y}))
    })
    assert.ok(shots.middle)
    await capture('shadow-strike-dash',shots.middle)
    await capture('shadow-strike-hit',shots.hit)
    data.dash = shots.dash
    assert.equal(data.dash.hits.length,1)
    const [hit] = data.dash.hits
    assert.equal(hit.ability,'Shadow Strike')
    // Expo.easeOut ends at 1 - 2^-10, leaving a subpixel remainder.
    data.dash.errorPx = Math.hypot(hit.x-data.dash.end.x,hit.y-data.dash.end.y)
    assert.ok(data.dash.errorPx < 1)
    await page.evaluate(() => {
        const s = window.scene41
        s.tweens.timeScale = 1
        window.probe41.release()
    })
    await page.waitForFunction(() => window.scene41.state==='fighting')
    data.combat = await page.evaluate(async () => {
        const s=window.scene41, {unit,resources}=window.probe41
        const frames=[]
        for(let i=0;i<45;i++) {
            const before=s.grid.worldToCell(unit.x,unit.y)?.row
            await new Promise(resolve=>window.game41.events.once('postrender',resolve))
            if (!unit.active) break
            const row=s.grid.worldToCell(unit.x,unit.y)?.row
            if (row !== undefined && before !== undefined && ![row,before].includes(unit.depth)) throw Error(`depth mismatch: ${before} -> ${row}, depth ${unit.depth}`)
            if (unit.body.width!==64 || unit.body.height!==64) throw Error('body mismatch')
            frames.push([row,unit.depth,unit.frame.name])
        }
        return {frames,resources:resources()}
    })
    assert.ok(data.combat.frames.length)
    assert.deepEqual(data.combat.resources,data.before)
    await capture('combat-mixed')
}

try {
    await preview()
    await page.goto('/'); await ready('Nova Masmorra')
    await loads(); await reversal()
    assert.deepEqual(report.errors, [])
} finally {
    writeFileSync(out('skeleton-assassin-check.json'), JSON.stringify(report,null,2)+'\n')
    await browser.close()
}
