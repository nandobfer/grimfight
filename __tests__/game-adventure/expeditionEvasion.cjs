const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
process.env.EXPEDITION_PREVIEW = '1'
const { party, click, wait } = require('./economyBrowser.cjs')
const dir = process.env.ADVENTURE_SHOTS
const timeout = 90000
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
        window.prepare = (kind, mode, capture) => {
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
            boss.cooldown = 0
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
                    row.end = now
                    restore.forEach(fn=>fn())
                    pause()
                    s.events.off('preupdate', observe)
                    s.events.off('adventure-impact', impact)
                }
            }
            s.events.on('preupdate', observe)
        }
    })
    const rows = []
    const cases = [0,1,2,3].map(k => [k,'stay'])
    if (name === 'Solo') cases.push([0,'wall'],[2,'ice'],[1,'cancel'], ...[0,1,2,3].map(k => [k,'dodge']))
    for (const [kind,mode] of cases) {
        const capture = Boolean(dir && name === 'Solo' && mode !== 'dodge')
        await p.evaluate(([k,m,c]) => prepare(k,m,c), [kind,mode,capture])
        await p.waitForFunction(() => row.frames.length >= 2 && row.frames[0][1] > row.frames[1][1], null, { timeout })
        if (mode === 'dodge') await p.keyboard.down('s')
        if (guest) await guest.waitForFunction(k => s.expedition.view?.strike?.kind === k, kind, { timeout })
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
            await guest.waitForFunction(hp => !s.expedition.view.strike && Math.abs(s.party[0].unit.health - hp) < 0.01, result.after[0].hp, {timeout})
            result.guest = await guest.evaluate(() => [...s.formation.npc.values()].map(({unit:u, ai}) => [u.id,u.x,u.y,u.health,ai.state]))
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
