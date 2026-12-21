const test = require('node:test')
const assert = require('node:assert/strict')
const { party, click, shot } = require('./economyBrowser.cjs')
const { pilot } = require('./expeditionExperience.cjs')
process.env.DUNGEON_SIZE = 'Pequena'
process.env.EXPEDITION_PREVIEW = '1'
const coop = !!process.env.LOCAL_SIGNAL
for (const [label,seed] of [['Trono Infernal','415'],['Necrópole','20']]) {
    test(label, async t => {
        process.env.DUNGEON_THEME = label
        process.env.DUNGEON_SEED = seed
        const pages = await party(t,seed,coop,'Laherce')
        const [p] = pages
        await click(p,/Grupo completo/i)
        await click(p,/Equipamentos/i)
        for (const page of pages) await page.evaluate(pilot,0)
        try {
            await p.waitForFunction(()=>journey.gate || journey.result,null,{timeout:150000})
            assert.ok(await p.evaluate(()=>!!journey.gate))
            await p.keyboard.press('e')
            for (const page of pages) await click(page,coop?'Estou pronto':'Enfrentar')
            await p.waitForFunction(()=>journey.result,null,{timeout:180000})
            assert.equal(await p.evaluate(()=>journey.result.phase),'won')
        } finally {
            t.diagnostic(JSON.stringify(await p.evaluate(()=>({at:journey.at,kills:journey.kills.map(k=>k.name),phase:s.expedition.phase}))))
            await shot(p,seed+'-result')
        }
    })
}
