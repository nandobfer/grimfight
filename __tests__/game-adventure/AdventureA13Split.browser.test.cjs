const test = require('node:test')
const assert = require('node:assert/strict')
const { party, click, wait } = require('./economyBrowser.cjs')

process.env.EXPEDITION_PREVIEW = '1'
process.env.DUNGEON_SIZE = 'Pequena'
process.env.DUNGEON_THEME = 'Vazio Abissal'
process.env.DUNGEON_SEED = '42'

test('Slime comum: proteção e barras ao reunir o grupo durante a divisão', async t => {
    const [host, guest] = await party(t, 'split', true, 'Maximus', 'Frank')
    const initial = await host.evaluate(() => {
        const slime = s.groups.flatMap(g => g.agents).find(a => a.actor.name === 'slime')?.actor
        if (!slime) throw Error('Falta Slime comum')
        slime.castAbility()
        window.half = s.enemyTeam.getChildren().find(u => u.id.startsWith('half:'))
        return half.splitRemaining
    })
    await wait(host, duration => half.splitRemaining < duration * .8, initial)
    await host.reload({waitUntil:'domcontentloaded'})
    await host.evaluate(async () => {
        const {EventBus} = await import('/src/game/tools/EventBus.ts')
        EventBus.once('game-ready', scene => {
            window.s = scene
            const halves = s.enemyTeam.getChildren().filter(u => u.name === 'slime' && u.splitGeneration)
            window.half = halves.find(u => u.id.startsWith('half:'))
            window.results = halves.map(u => {
                const hit = () => {
                    const before = u.health
                    u.takeDamage(1, s.hero, 'true')
                    return before - u.health
                }
                const result = { remaining: u.splitRemaining, locked: u.moveLocked && u.attackLocked && u.manaLocked && !u.canBeTargeted, before: hit() }
                const check = () => {
                    if (u.splitRemaining) return
                    s.events.off('postupdate', check)
                    result.released = !u.moveLocked && !u.attackLocked && !u.manaLocked && u.canBeTargeted
                    result.after = hit()
                }
                s.events.on('postupdate', check)
                return result
            })
        })
    })
    for (const name of ['Jogar','Aventura',/Reunir grupo/i]) await click(host,name)
    const code = await host.getByTestId('room').innerText()
    await guest.goto('about:blank')
    await guest.goto(process.env.PREVIEW_URL+'/?preview=expedition#aventura='+code,{waitUntil:'domcontentloaded'})
    await guest.evaluate(async () => {
        const {EventBus} = await import('/src/game/tools/EventBus.ts')
        EventBus.once('game-ready', scene => window.s = scene)
    })
    await wait(guest,()=>document.body.innerText.includes('J2'))
    await click(guest,/Frank/i)
    await click(guest,/Estou pronto/i)
    await click(host,/Iniciar aventura/i)
    await wait(host,()=>window.results?.every(r => r.after !== undefined))
    const results = await host.evaluate(()=>results)
    assert.equal(results.length,2)
    for (const r of results) {
        assert.ok(r.remaining > 0 && r.remaining < initial)
        assert.ok(r.locked && r.released && r.before === 0 && r.after > 0, JSON.stringify(r))
    }
    const checkBars = async () => {
        const [id, scale] = await host.evaluate(()=>[half.id,half.baseScale])
        await wait(guest, ([id,scale]) => window.s?.enemyTeam.getChildren().some(u=>u.id===id && u.scale===scale), [id,scale])
        const bars = await guest.evaluate(id => {
            const u = s.enemyTeam.getChildren().find(u=>u.id===id)
            return [u.baseScale,u.hud.healthBar.width,u.hud.healthBar.offsetY]
        },id)
        assert.deepEqual(bars,[scale,40*scale,-30*scale-11])
        return scale
    }
    const scale = await checkBars()
    await host.evaluate(()=>half.castAbility())
    assert.ok(await checkBars() < scale)
})
