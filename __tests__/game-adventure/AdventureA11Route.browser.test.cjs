const test = require('node:test')
const assert = require('node:assert/strict')
const {party, click, shot} = require('./economyBrowser.cjs')
const {pilot} = require('./expeditionExperience.cjs')
process.env.DUNGEON_SIZE = 'Pequena'
const seed = process.env.DUNGEON_SEED
const coop = !!process.env.LOCAL_SIGNAL
const chamber = !!process.env.A11_CHAMBER
if (chamber) process.env.EXPEDITION_PREVIEW='1'
for (const [id,label,recommended] of process.env.A12 ? [['infernal-throne','Trono Infernal','415'],['necropolis','Necrópole','20'],['dark-dungeon','Masmorra','42']] : [['frozen-cathedral','Catedral Congelada'],['forgotten-forest','Floresta Esquecida']]) {
    test(label, async t=>{
        process.env.DUNGEON_THEME = label
        process.env.DUNGEON_SEED = seed ?? recommended ?? (id === 'forgotten-forest' && !chamber ? '39' : '73')
        const name = id+(chamber?'-chamber-':'-route-')+process.env.DUNGEON_SEED+(coop?'-coop':'')
        const pages = await party(t,name,coop,'Laherce')
        const [p] = pages
        try {
            if(chamber){
                await click(p,/Grupo completo/i)
                await click(p,/Antessala/i)
                await p.waitForFunction(()=>s.geometry.interaction.near?.bounds.gate)
            }
            for(const page of pages){
                await page.evaluate(()=>{
                    const spells = new Set(), durations=[]
                    const measure=()=>{
                        const strike=s.expedition.view?.strike
                        if(strike)spells.add(strike.name)
                        durations.push(s.game.loop.delta)
                    }
                    s.events.on('postupdate',measure)
                    window.report=()=>{
                        s.events.off('postupdate',measure)
                        durations.sort((a,b)=>a-b)
                        return {spells:[...spells], frames:durations.length, p95:durations[Math.floor(.95*durations.length)],
                            fps:1000*durations.length/durations.reduce((a,b)=>a+b,0),at:journey.at, kills:journey.kills.map(k=>k.name), phase:s.expedition.phase}
                    }
                })
                await page.evaluate(pilot,Number(process.env.BRANCH||0))
            }
            await p.waitForFunction(()=>journey.gate||journey.result,null,{timeout:300000})
            assert.ok(await p.evaluate(()=>!!journey.gate))
            await shot(p,name+'-gate')
            await p.keyboard.press('e')
            for(const page of pages)await click(page,coop?'Estou pronto':'Enfrentar')
            await p.waitForFunction(()=>journey.result,null,{timeout:420000})
            await shot(p,name+'-result')
            assert.equal(await p.evaluate(()=>journey.result.phase),'won')
        }finally{
            for(const page of pages)t.diagnostic(JSON.stringify(await page.evaluate(()=>window.report?.())))
        }
    })
}
