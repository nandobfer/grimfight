const test = require('node:test')
const assert = require('node:assert/strict')
const { party, wait, click, shot } = require('./economyBrowser.cjs')

process.env.DUNGEON_SIZE = 'Pequena'
process.env.EXPEDITION_PREVIEW = '1'

async function sample() {
    const times = []
    let last = performance.now()
    for (let i=0; i<70; i++) {
        await new Promise(resolve=>requestAnimationFrame(resolve))
        const now = performance.now()
        if (i>=10) times.push(now-last)
        last = now
    }
    const ms = times.reduce((a,b)=>a+b)/times.length
    return {phase:s.expedition.flow.phase, fps:1000/ms, ms, p95:times.sort((a,b)=>a-b)[56]}
}

for (const [label,seed] of [['Masmorra','42'],['Templo Celestial','1483'],['Vazio Abissal','1327']]) {
    test(label, async t => {
        process.env.DUNGEON_THEME = label
        process.env.DUNGEON_SEED = seed
        const [p] = await party(t, seed, false, 'Maximus')
        const explore = await p.evaluate(sample)
        await shot(p,seed+'-entrada')
        await click(p,/Grupo completo/i)
        await click(p,/Antessala/i)
        await wait(p,()=>s.geometry.interaction.near?.bounds.gate)
        await p.keyboard.press('e')
        await click(p,'Enfrentar')
        await wait(p,()=>s.expedition.boss.strike)
        const battle = await p.evaluate(sample)
        t.diagnostic(JSON.stringify({label, explore, battle}))
        assert.equal(battle.phase,'battle')
        await shot(p,seed+'-combate')
    })
}
