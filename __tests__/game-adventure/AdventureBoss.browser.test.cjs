const test = require('node:test')
const { party, click, wait } = require('./economyBrowser.cjs')
const fs = require('node:fs')
const assert = require('node:assert/strict')
process.env.EXPEDITION_PREVIEW = '1'
process.env.DUNGEON_SIZE = 'Pequena'
if (process.env.ADVENTURE_SHOTS) fs.mkdirSync(process.env.ADVENTURE_SHOTS,{recursive:true})
const coop = !!process.env.LOCAL_SIGNAL
for (const [id,label] of [['king',''],['ice','Catedral Congelada'],['forest','Floresta Esquecida']]) {
    const name = id + (coop ? '-coop' : '-solo')
    if (process.env.BOSS && process.env.BOSS !== id) continue
    test(name, async t => {
        process.env.DUNGEON_THEME = label
        const pages = await party(t,name,coop,'Maximus'), p = pages[0]
        await click(p,/Grupo completo/i)
        await click(p,/Antessala/i)
        await wait(p,()=>s.geometry.interaction.near?.bounds.gate)
        await p.evaluate(()=>{
            const k=s.expedition.ruler, now=()=>Math.round(s.combatClock.nowMs)
            window.log=[]
            const record=(...args)=>window.log.push([now(),...args])
            s.events.on('adventure-attack',u=>{if(u===k)record('basic')})
            k.on('afterAttack',u=>record('contact',u?.name))
            k.on('died',()=>record('win',s.playerTeam.getChildren().map(u=>[u.name,u.health,u.shield])))
            let prev
            s.events.on('postupdate',()=>{
                const w=s.expedition.boss.strike
                if(w!==prev)record(w?.name||'end',w?.radius,w?.lanes?.length,k.health,h.health)
                prev=w
            })
        })
        await p.keyboard.press('e')
        for(const page of pages)await click(page,coop?'Estou pronto':'Enfrentar')
        await wait(p,()=>s.expedition.phase==='battle')
        if(process.env.DODGE){
            for(const key of ['a','s','d','w','a','s','d','w']){
                if(!await p.evaluate(()=>s.expedition.phase==='battle'))break
                await p.keyboard.down(key)
                await p.waitForTimeout(700)
                await p.keyboard.up(key)
            }
        }
        await p.waitForFunction(()=>s.expedition.phase!=='battle'||s.encounter.phase==='defeat',null,{timeout:240000})
        const data=await p.evaluate(()=>({log:window.log,result:s.expedition.phase,scale:s.expedition.ruler.scale,config:s.settings,damage:s.expedition.boss.bossDamage?.snapshot()}))
        console.log(name,data)
        if(process.env.ADVENTURE_SHOTS)fs.writeFileSync(`${process.env.ADVENTURE_SHOTS}/${name}.json`,JSON.stringify(data))
        assert.ok(data.log.some(([,kind])=>kind==='contact'))
        assert.ok(data.scale>2)
    })
}
