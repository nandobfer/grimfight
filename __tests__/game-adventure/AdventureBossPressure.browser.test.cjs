const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { party, click, wait } = require('./economyBrowser.cjs')

process.env.EXPEDITION_PREVIEW = '1'
process.env.DUNGEON_SIZE = 'Pequena'
if (process.env.ADVENTURE_SHOTS) fs.mkdirSync(process.env.ADVENTURE_SHOTS,{recursive:true})
process.env.DUNGEON_THEME = 'Catedral Congelada'
const trio = !!process.env.LOCAL_SIGNAL
const name = trio ? 'trio' : 'fragile'

test('Catedral: pressão com grupo reduzido e recorte simultâneo', async t => {
    const pages = await party(t,name,trio ? 3 : false,trio ? 'Maximus' : 'Vania')
    const [host] = pages
    await click(host,/Antessala/i)
    await wait(host,()=>s.geometry.interaction.near?.bounds.gate)
    await Promise.all(pages.map(page=>page.evaluate(()=>{
        const exp = s.expedition
        window.observed = {started:[], resolved:[], frames:[], scale:0, body:0}
        const measure = () => {
            if (exp.phase !== 'battle') return
            const k=exp.ruler, fx=exp.effects, w=exp.view?.strike
            observed.scale=k.scale
            observed.body=k.body.width/k.body.sourceWidth
            const elapsed=Math.round(s.combatClock.nowMs)
            if (w && !observed.started.some(e=>e[0]===exp.view.sequence))
                observed.started.push([exp.view.sequence,w.name,elapsed,w.lanes?.length])
            if (fx.impact && !observed.resolved.some(e=>e[0]===fx.sequence))
                observed.resolved.push([fx.sequence,fx.impact.name,elapsed,fx.images.length])
            if(w?.lanes && observed.frames.length===0)observed.frames=fx.images.map(i=>i.frame.name)
        }
        s.events.on('postupdate',measure)
        window.finish=()=>{
            s.events.off('postupdate',measure)
            return {...observed,settings:s.settings,damage:exp.boss.bossDamage.snapshot(),phase:exp.phase}
        }
    })))
    await host.keyboard.press('e')
    for (const page of pages) await click(page,trio?'Estou pronto':'Enfrentar')
    await wait(host,()=>s.expedition.phase==='battle')
    await host.keyboard.down('a')
    await host.waitForTimeout(500)
    await host.keyboard.up('a')
    await host.waitForFunction(()=>s.expedition.phase!=='battle',null,{timeout:90000})
    const results=await Promise.all(pages.map(page=>page.evaluate(()=>finish())))
    if (process.env.ADVENTURE_SHOTS) fs.writeFileSync(`${process.env.ADVENTURE_SHOTS}/${name}.json`, JSON.stringify(results,null,2))
    for(const result of results){
        assert.ok(result.started.length)
        assert.ok(result.resolved.length)
        assert.ok(Math.abs(result.scale-result.body)<.01)
        for(const [sequence,attack] of result.resolved)assert.ok(results[0].resolved.some(([id,label])=>id===sequence && label===attack))
        if(result.started.some(e=>e[3]))assert.ok(result.frames.length>1)
    }
})
