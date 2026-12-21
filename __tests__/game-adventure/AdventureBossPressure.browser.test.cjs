const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const { party, click, wait } = require('./economyBrowser.cjs')

process.env.EXPEDITION_PREVIEW = '1'
process.env.DUNGEON_SIZE = 'Pequena'
if (process.env.ADVENTURE_SHOTS) fs.mkdirSync(process.env.ADVENTURE_SHOTS,{recursive:true})
const trio = !!process.env.LOCAL_SIGNAL

for (const theme of ['Catedral Congelada', '']) test(`Rupturas até a derrota: ${theme || 'Masmorra Sombria'}`, async t => {
    process.env.DUNGEON_THEME=theme
    const name = (trio ? 'trio' : 'fragile') + (theme ? '-ice' : '-king')
    const pages = await party(t,name,trio ? 3 : false,trio ? 'Maximus' : 'Vania')
    const [host] = pages
    // The procedural rotation of the floor: one full pass, in the plan's own order.
    const pattern = await host.evaluate(()=>s.expedition.boss.pattern.map(a=>({name:a.name,spikes:!!a.spikes,laned:a.shape==='strip'&&!!a.layout})))
    const sequence = pattern.map(a=>a.name)
    await click(host,/Antessala/i)
    await wait(host,()=>s.geometry.interaction.near?.bounds.gate)
    await Promise.all(pages.map(page=>page.evaluate(()=>{
        const exp = s.expedition
        window.observed = {started:[], resolved:[], frames:[], scale:0, body:0,geometry:[],impacts:[]}
        const geometry=({remaining,...shape})=>structuredClone(shape)
        const measure = () => {
            if (exp.phase !== 'battle' && exp.phase !== 'lost') return
            const k=exp.ruler, fx=exp.effects, w=exp.view?.strike
            observed.scale=k.scale
            observed.body=k.body.width/k.body.sourceWidth
            const elapsed=Math.round(s.combatClock.nowMs)
            const visible=fx.images.some(i=>i.visible && i.mask===fx.mask && s.cameras.main.renderList.includes(i))
            if (w && visible && !fx.impact && !observed.started.some(e=>e[0]===exp.view.sequence)) {
                observed.started.push([exp.view.sequence,w.name,elapsed,w.lanes?.length])
                observed.geometry.push(geometry(w))
            }
            const frame=fx.frames.names[Math.ceil(fx.frames.clip.phases[1][1]*fx.frames.names.length)]
            if (fx.impact && visible && fx.images.every(i=>i.frame.name===frame) && !observed.resolved.some(e=>e[0]===fx.sequence)) {
                observed.resolved.push([fx.sequence,fx.impact.name,elapsed,fx.images.length,exp.phase])
                observed.impacts.push(geometry(fx.impact))
            }
            if(w?.lanes && observed.frames.length===0)observed.frames=fx.images.map(i=>i.frame.name)
        }
        s.events.on('render',measure)
        window.finish=()=>{
            s.events.off('render',measure)
            return {...observed,settings:s.settings,damage:exp.boss.bossDamage.snapshot(),phase:exp.phase}
        }
    })))
    await host.keyboard.press('e')
    for (const page of pages) await click(page,trio?'Estou pronto':'Enfrentar')
    await wait(host,()=>s.expedition.phase==='battle')
    // Controlled presentation test: keep every human in reach through the full
    // sequence. The final special itself must deal lethal damage via combat.
    await host.evaluate(last=>{
        const exp=s.expedition
        const stage=()=>{
            if(exp.phase!=='battle')return
            const lethal=exp.boss.strike?.name===last
            for(const {unit} of exp.party.people){
                unit.teleportTo(exp.ruler.x+55,exp.ruler.y)
                unit.shield=lethal?0:unit.maxHealth*100
                if(lethal)unit.health=1
            }
        }
        stage()
        s.events.on('postupdate',stage)
        const finish=window.finish
        window.finish=()=>{s.events.off('postupdate',stage);return finish()}
    },sequence.at(-1))
    await host.waitForFunction(()=>s.expedition.phase!=='battle',null,{timeout:90000})
    await Promise.all(pages.map(page=>page.waitForFunction(()=>observed.resolved.some(e=>e[4]==='lost'),null,{timeout:5000})))
    const results=await Promise.all(pages.map(page=>page.evaluate(()=>finish())))
    if (process.env.ADVENTURE_SHOTS) fs.writeFileSync(`${process.env.ADVENTURE_SHOTS}/${name}.json`, JSON.stringify(results,null,2))
    for(const result of results){
        assert.ok(result.started.length)
        assert.ok(result.resolved.length)
        assert.ok(Math.abs(result.scale-result.body)<.01)
        const order = rows=>rows.map(([id,label])=>[id,label])
        assert.deepEqual(order(result.resolved),order(results[0].resolved))
        assert.deepEqual(order(result.started),order(result.resolved))
        assert.deepEqual(result.resolved.map(e=>e[1]),sequence)
        assert.deepEqual(result.impacts,result.geometry)
        assert.equal(JSON.stringify(result.geometry),JSON.stringify(results[0].geometry))
        assert.equal(result.geometry.some(g=>g.spikes),pattern.some(a=>a.spikes))
        if(pattern.some(a=>a.laned)) assert.ok(result.geometry.some(g=>g.lanes?.some(l=>l.regions?.length)))
        if(result.started.some(e=>e[3]))assert.ok(result.frames.length>1)
    }
})
