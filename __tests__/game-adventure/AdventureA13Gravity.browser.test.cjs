const test = require('node:test')
const assert = require('node:assert/strict')
const { party, click, wait } = require('./economyBrowser.cjs')

process.env.EXPEDITION_PREVIEW='1'
process.env.DUNGEON_SIZE='Pequena'
process.env.DUNGEON_THEME='Vazio Abissal'
process.env.DUNGEON_SEED='1327'

test('J2 resiste ao Colapso com movimento e sai antes do impacto',async t=>{
    const pages = await party(t,'gravity',true,'Maximus','Frank')
    const [host,guest] = pages
    await click(host,/Antessala/i)
    await wait(host,()=>s.geometry.interaction.near?.bounds.gate)
    await host.keyboard.press('e')
    for (const p of pages) await click(p,'Estou pronto')
    await wait(host,()=>s.expedition.phase==='battle')
    // Place both actors for this diagnostic only. The authority drives the cast and movement.
    await host.evaluate(async()=>{
        const {unoccupied}=await import('/src/game/systems/MonsterAttacks/EnemyGuards.ts')
        const {bodyExtentsOf}=await import('/src/game/systems/Movement/ArenaBounds.ts')
        const {hit}=await import('/src/game/systems/MonsterAttacks/StrikeGeometry.ts')
        const {boss,ruler,center,plan}=s.expedition
        ruler.teleportTo(center.x,center.y)
        s.party[0].unit.teleportTo(center.x-110,center.y)
        const unit=s.party[1].unit
        const contact=bodyExtentsOf(ruler).right+bodyExtentsOf(unit).left
        const radius=boss.pattern[plan.attacks.indexOf('gravity')].radius
        if(contact>=radius-12) throw Error(`No room for pull: ${contact}/${radius}`)
        unit.teleportTo(center.x+(contact+radius)/2,center.y)
        boss.resume({index:plan.attacks.indexOf('gravity'),cooldown:0,enraged:false})
        const samples = window.samples=[]
        const record=()=>{
            const w=boss.strike
            if(w && !samples.length){
                const p={x:unit.x-1,y:unit.y}
                window.detail={contact,free:unoccupied(ruler,unit,p),clear:s.nav.clear(unit,p,bodyExtentsOf(unit)),inside:hit(w,unit)}
            }
            if(w?.preparation==='gravity') samples.push([unit.x-w.origin.x,w.radius,w.remaining,unit.y-w.origin.y,unit.moveLocked,unit.isInvulnerable,unit.speed])
            else if(samples.length) { s.events.off('postupdate',record); window.complete=true }
        }
        s.events.on('postupdate',record)
    })
    await wait(guest,()=>s.expedition.view?.strike?.preparation==='gravity')
    await wait(host,()=>window.complete || (samples.length>1 && samples.at(-1)[0]<samples[0][0]-4))
    await guest.keyboard.down('d')
    await wait(host,()=>window.complete)
    await guest.keyboard.up('d')
    const points=await host.evaluate(()=>samples)
    t.diagnostic(JSON.stringify(await host.evaluate(()=>detail)))
    const last=points.at(-1)
    t.diagnostic(JSON.stringify({start:points[0],closest:Math.min(...points.map(p=>p[0])),last}))
    assert.ok(Math.min(...points.map(p=>p[0]))<points[0][0]-4)
    assert.ok(last[0]>last[1] && last[2]>0)
    await wait(guest,()=>s.expedition.view?.strike?.preparation!=='gravity')
})
