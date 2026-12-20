const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
process.env.EXPEDITION_PREVIEW = '1'
const { party, click, wait } = require('./economyBrowser.cjs')
const dir = process.env.ADVENTURE_SHOTS
const timeout = 90000
const tolerance = 9 // One 20 Hz snapshot at 180 px/s.
if (dir) fs.mkdirSync(dir, { recursive: true })

for (const name of ['Solo', 'Coop', 'Andar10']) test(name, async t => {
    const [p, guest] = await party(t, name, name === 'Coop', 'Maximus')
    if (name === 'Andar10') {
        await click(p, '10')
        await wait(p, () => s.floor === 10 && !s.loading && s.combatClock.nowMs > 0)
    }
    await click(p, /Grupo completo/i)
    await click(p, /Antessala/i)
    await wait(p, () => s.geometry.interaction.near?.bounds.gate)
    await p.keyboard.press('e')
    await click(p, guest ? /Estou pronto/i : /^Enfrentar$/i)
    if (guest) await click(guest, /Estou pronto/i)
    await wait(p, () => s.expedition.flow.phase === 'battle')
    await p.evaluate(async () => {
        const { hit } = await import('/src/game/systems/Adventure/Expedition/AdventureStrike.ts?evidence')
        const { king, boss, center } = s.expedition
        const npcs = [...s.formation.npc.values()]
        const units = [h, ...npcs.map(n => n.unit)]
        const sample = strike => units.map(u => ({ id:u.id, name:u.name, x:u.x, y:u.y, hp:u.health, shield:u.shield,
            speed:u.body.velocity.length(), state:u.control.state, frozen:u.frozen, inside:hit(strike, u) }))
        king.critChance = 0
        king.minDamageMultiplier = king.maxDamageMultiplier = 1
        const pause = () => { boss.cooldown = 1e7 }
        boss.strike = undefined
        s.formation.warn(undefined)
        pause()
        window.prepare = (kind, mode, capture, coop) => {
            const x = center.x + (mode === 'wall' ? 190 : 0), y = center.y
            king.frozen = false
            king.health = king.maxHealth * (mode === 'dodge' ? 0.45 : 1)
            king.teleportTo(x, y)
            king.stopMoving()
            const slots = [[38,0],[49,2],[-160,0],[-145,85],[-46,-15],[-58,40]]
            units.forEach((u,i) => {
                u.frozen = false
                u.stopMoving()
                u.teleportTo(x + slots[i][0], y + slots[i][1])
                u.health = u.maxHealth
                u.shield = 0
                u.mana = 0
            })
            if (mode === 'ice') npcs[0].unit.frozen = true
            const row = window.row = { kind, mode, hits:[], frames:[] }
            const visible = o => o.visible && o.alpha > 0 && o.scaleX > 0 && o.scaleY > 0
            const particles = () => s.children.list.filter(o=>o.alive && Array.isArray(o.alive)).flatMap(o=>o.alive.map(a=>[o,a]))
            let oldText, oldParticles
            const snapshot = () => {
                oldText = new Set(s.children.list.filter(o => o.front && o.visible))
                oldParticles = new Set(particles().map(([,a])=>a))
            }
            // Observe immediately around each real hit: pooled text can be released after preupdate.
            const restore = units.map(u => {
                const take = u.takeDamage
                u.takeDamage = function(...args) {
                    snapshot()
                    return take.apply(this,args)
                }
                return () => { u.takeDamage = take }
            })
            const impact = (u, type, value) => {
                if (!units.includes(u)) return
                const text = s.children.list.find(o => o.front && !oldText.has(o) && visible(o) && Math.abs(o.x-u.x)<=2 && o.y===u.y-54)
                const blood = particles().filter(([o,a])=> !oldParticles.has(a) && visible(o) && a.alpha>0 && a.scaleX>0 && a.scaleY>0 &&
                    Math.hypot(o.x+a.x-u.x,o.y+a.y-u.y)<1)
                row.hits.push({ id:u.id, type, value, time:s.combatClock.nowMs, layers:text && [text.front,text.back].map(l=>visible(l)&&l.text), particles:blood.length })
            }
            s.events.on('adventure-impact', impact)
            boss.index = kind
            if (coop) {
                // Hold the setup until the guest actually displays the same starting point.
                npcs[0].unit.frozen = true
                window.startTrial = () => {
                    npcs[0].unit.frozen = mode === 'ice'
                    boss.cooldown = 0
                }
            } else boss.cooldown = 0
            let strike
            const observe = () => {
                const now = s.combatClock.nowMs
                if (boss.strike) {
                    if (!strike) {
                        strike = boss.strike
                        row.start = now
                        row.before = sample(strike)
                        row.duration = strike.duration
                        row.rage = boss.enraged
                    }
                    row.frames.push([now, strike.remaining, npcs[0].unit.x, npcs[0].unit.y, npcs[0].ai.state])
                    if (capture && row.frames.length >= 2 && row.frames[0][1] > strike.remaining && !row.capture) {
                        row.capture = now
                        s.game.events.once('postrender', () => {
                            s.game.loop.sleep()
                            row.rendered = true
                        })
                    }
                    if (mode === 'cancel' && strike.remaining < strike.duration / 2) king.frozen = true
                } else if (strike) {
                    row.after = sample(strike)
                    if (coop) {
                        npcs[0].unit.stopMoving()
                        npcs[0].unit.frozen = true
                    }
                    row.end = now
                    restore.forEach(fn=>fn())
                    pause()
                    s.events.off('preupdate', observe)
                    s.events.off('adventure-impact', impact)
                }
            }
            s.events.on('preupdate', observe)
            return { id:npcs[0].unit.id, x:npcs[0].unit.x, y:npcs[0].unit.y, hp:npcs[0].unit.health }
        }
    })
    const rows = []
    const cases = [0,1,2,3].map(k => [k,'stay'])
    if (guest) {
        cases.push([2,'ice'])
        await guest.evaluate(() => {
            const combat = s.replication.combat
            const receive = combat.receive.bind(combat)
            const visible = o => o.visible && o.alpha > 0 && o.scaleX > 0 && o.scaleY > 0
            combat.receive = e => {
                const trial = window.trial
                const u = combat.actors[e.index]
                if (!trial || e.action !== 'impact' || !u || ![trial.id,s.party[0].unit.id].includes(u.id)) return receive(e)
                const old = new Set(s.children.list.filter(o=>o.front && o.visible))
                receive(e)
                const text = s.children.list.find(o=>o.front && !old.has(o) && visible(o) && Math.abs(o.x-u.x)<=2 && o.y===u.y-54)
                const hit = { id:u.id, x:u.x, y:u.y, time:s.combatClock.nowMs, value:e.value,
                    layers:text && [text.front,text.back].map(l=>visible(l)&&l.text) }
                trial.hits.push(hit)
                s.game.events.once('postrender',()=>{
                    hit.rendered = !!text && visible(text) && s.cameras.main.worldView.contains(text.x,text.y) &&
                        [text.front,text.back].every(l=>visible(l) && l.text===String(Math.round(e.value)))
                })
            }
            window.readNpc = id => {
                const n = [...s.formation.npc.values()].find(n=>n.unit.id===id)
                if (!n?.unit.visible) return
                const {x,y,health:hp,shield} = n.unit
                return {id,x,y,hp,shield,state:n.ai.state,time:s.combatClock.nowMs}
            }
            s.events.on('postupdate',()=>{
                if (!window.trial || s.expedition.view?.strike?.kind !== trial.kind) return
                const sample = readNpc(trial.id)
                if (sample) trial.frames.push(sample)
            })
        })
    }
    if (name === 'Solo') cases.push([0,'wall'],[2,'ice'],[1,'cancel'], ...[0,1,2,3].map(k => [k,'dodge']))
    for (const [kind,mode] of cases) {
        const capture = Boolean(dir && name === 'Solo' && mode !== 'dodge')
        const start = await p.evaluate(args => prepare(...args), [kind,mode,capture,!!guest])
        if (guest) {
            await guest.waitForFunction(a=>{
                const n=readNpc(a.id)
                return n && n.hp===a.hp && Math.hypot(n.x-a.x,n.y-a.y)<1
            },start,{timeout})
            await guest.evaluate(([id,kind])=>{window.trial={id,kind,before:readNpc(id),frames:[],hits:[]}},[start.id,kind])
            await p.evaluate(()=>startTrial())
        }
        await p.waitForFunction(() => row.frames.length >= 2 && row.frames[0][1] > row.frames[1][1], null, { timeout })
        if (mode === 'dodge') await p.keyboard.down('s')
        if (guest) await guest.waitForFunction(() => trial.frames.length, null, { timeout })
        if (capture) {
            await p.waitForFunction(() => row.rendered, null, { timeout })
            const path = `${dir}/${kind}-${mode}.png`
            try {
                await p.screenshot({path})
                const pixels = await require('./expeditionPixels.cjs')(path)
                await p.evaluate(n=>row.pixels=n,pixels)
            } finally {
                await p.evaluate(()=>s.game.loop.wake())
            }
        }
        await p.waitForFunction(() => row.end, null, { timeout })
        if (mode === 'dodge') await p.keyboard.up('s')
        const result = await p.evaluate(() => row)
        rows.push(result)
        if (guest) {
            const [hero,npc] = result.after
            const hits = result.hits.filter(h=>[hero.id,npc.id].includes(h.id))
            await guest.waitForFunction(([hp,a,count,tol])=>{
                const n=readNpc(a.id)
                return !s.expedition.view.strike && Math.abs(s.party[0].unit.health-hp)<0.01 && n &&
                    Math.abs(n.hp-a.hp)<0.01 && Math.hypot(n.x-a.x,n.y-a.y)<=tol &&
                    trial.hits.length>=count && trial.hits.every(h=>h.rendered!==undefined)
            },[hero.hp,npc,hits.length,tolerance],{timeout})
            const g = result.guest = await guest.evaluate(()=>({...trial,after:readNpc(trial.id)}))
            const a = result.before[1]
            assert.equal(g.before.id,npc.id)
            assert.equal(g.after.id,npc.id)
            assert.equal(g.before.hp-g.after.hp,a.hp-npc.hp)
            assert.equal(g.after.shield,npc.shield)
            assert.ok(Math.hypot(g.after.x-g.before.x-(npc.x-a.x),g.after.y-g.before.y-(npc.y-a.y))<=tolerance+1)
            if (mode!=='ice') {
                assert.ok(g.frames.some(f=>f.state==='Esquivando'))
                assert.ok(g.frames.some(f=>Math.hypot(f.x-g.before.x,f.y-g.before.y)>tolerance))
            } else assert.equal(g.hits.filter(h=>h.id===npc.id).length,1)
            assert.equal(g.hits.length,hits.length)
            for(const h of hits) {
                const remote=g.hits.find(e=>e.id===h.id)
                assert.deepEqual(remote?.layers,h.layers,JSON.stringify(g))
                assert.ok(remote.rendered,JSON.stringify(remote))
            }
        }
        if (dir) fs.writeFileSync(`${dir}/${name}.json`, JSON.stringify(rows))
        const [hero, npc] = result.after
        const lost = result.before[0].hp - hero.hp
        t.diagnostic(JSON.stringify([kind, mode, lost, npc.inside, result.frames.length, result.end-result.start]))
        assert.ok(result.before[0].inside)
        assert.equal(lost > 0, !['cancel','dodge'].includes(mode))
        assert.equal(result.hits.filter(e => e.id === hero.id).length, Number(lost > 0))
        for (const hit of result.hits) {
            assert.deepEqual(hit.layers, Array(2).fill(String(Math.round(hit.value))))
            assert.ok(hit.particles > 0, JSON.stringify(hit))
        }
        if (mode === 'ice') {
            assert.equal(npc.x, result.before[1].x)
            assert.equal(npc.y, result.before[1].y)
            assert.ok(npc.hp < result.before[1].hp)
        } else if (mode !== 'cancel') {
            assert.ok(result.frames.some(f => f[4] === 'Esquivando'))
            assert.equal(npc.inside, false)
        } else assert.equal(result.hits.length, 0)
    }
})
