const test = require('node:test')
const assert = require('node:assert/strict')
const {party} = require('./economyBrowser.cjs')
const {walk} = require('./expeditionJourney.cjs')
const {pilot} = require('./expeditionExperience.cjs')

// Direct route, no purchases. Each row starts from a fresh roster, including after a wipe.
const teams = {
    melee: ['dracula','frank','arthas','grok','ymir','lalatina'],
    ranged: ['vania','jadis','reno','yue','nala','banguela'],
    support: ['melo','jacrost','helyna','lalatina','melisandre','chichi'],
    mixed: ['dracula','vania','melo','arthas','yue','grok'],
}
const cases = [
    ['Masmorra',42,'small',1,3], ['Catedral Congelada',108,'medium',2,3],
    ['Floresta Esquecida',133,'large',5,6], ['Trono Infernal',182,'small',10,3],
    ['Necrópole',42,'medium',15,6], ['Templo Celestial',108,'large',20,6],
    ['Vazio Abissal',133,'small',1,3], ['Covil do Dragão',108,'small',1,3],
    ['Covil do Dragão',133,'large',20,6],
]

async function setup({names, floor, size, seed, before}) {
    const {AdventureRoster} = await import('/src/game/systems/Adventure/Expedition/AdventurePersistence.ts')
    const {gain, entryProgress} = await import('/src/game/systems/Adventure/Expedition/AdventureExperience.ts')
    const {progression} = await import('/src/game/systems/Adventure/Expedition/AdventureBalance.ts')
    if(before && s.settings.theme==='dragons-lair'){
        const {economy}=await import('/src/game/systems/Adventure/Economy/AdventureEconomyBalance.ts')
        economy.smallChestExtra.fill(0)
    }
    const game=s.game, dt=1000/30
    Phaser.Math.RND.sow([String(seed)])
    game.loop.sleep()
    window.frame=()=>{
        game.loop.frame++
        game.loop.now+=dt
        game.headlessStep(game.loop.now,dt)
    }
    s.autosave.cancel()
    localStorage.removeItem('grimfight:adventure:expedition:preview:expedition')
    s.pilot=names[0]
    s.settings={...s.settings,floor,size,seed}
    s.roster=new AdventureRoster()
    s.roster.lineup=names.slice(1)
    s.reload()
    for(let i=0;i<5;i++)frame()
    for(const [view,key] of [[s.rig,'update'],[s.lighting,'sync'],[s.fog,'sync'],[s.minimap,'sync'],[s.autosave,'tick']])view[key]=()=>{}
    // Prior floors only: boss and half of the common encounter budget. No claims on this floor.
    let xp=entryProgress()
    for(let i=1;i<floor;i++)xp=gain(xp,Math.round((progression.boss+progression.budget/2)*(1+progression.growth*(i-1))))
    const units=[h,...Array.from(s.formation.npc.values(),n=>n.unit)]
    if(units.map(u=>u.name).join()!==names.join() || s.floor!==floor)throw Error('Unexpected starting lineup')
    if(floor>1){
        const {advanceParty}=await import('/src/game/systems/Adventure/Party/AdventureRecruitment.ts')
        s.formation.experience.sync(xp)
        for(const serial of s.formation.npc.keys())s.formation.experience.join(serial,xp)
        advanceParty(xp.level,[h],units.slice(1).map(unit=>({unit,level:xp.level})))
        for(const unit of units){
            s.economy.gear.rebuild(unit)
            unit.health=unit.maxHealth
            if(unit.level!==xp.level || unit.health<unit.baseMaxHealth)throw Error('Invalid entry profile')
        }
    }
    const start=s.combatClock.nowMs
    window.row={theme:s.settings.theme,seed,size,floor,party:names.join('+'),level:xp.level,boss:s.expedition.ruler.name,
        travelDamage:0,bossDamage:0,falls:0,travelMs:0,bossMs:0}
    s.events.on('adventure-impact',(unit,type,damage)=>{
        if(units.includes(unit))row[s.expedition.phase==='battle'?'bossDamage':'travelDamage']+=damage
    })
    for(const u of units)u.on('died',()=>row.falls++)
    window.finish=outcome=>({...row,outcome,survivors:units.filter(u=>u.active).length,xp:s.formation.experience.progress.total-xp.total})
    window.pump=async(done,limit)=>{
        for(let i=0;i<limit && !done();i++){
            frame()
            if(i%60===0)await Promise.resolve()
        }
        if(!done())throw Error('Simulation stalled: '+JSON.stringify(row))
    }
    const b=s.expedition.gate.bounds
    window.started=start
    return {x:b.x+b.width/2,y:b.y+b.height/2}
}

for(const [label,seed,size,floor,count] of cases){
    if(process.env.CASE && !process.env.CASE.split(',').includes(label+floor))continue
    test(label+floor, async t=>{
        const before=!!process.env.BEFORE
        if(before && label!=='Covil do Dragão')process.env.PREVIEW_URL=process.env.BASELINE_URL
        else process.env.PREVIEW_URL=process.env.CURRENT_URL
        Object.assign(process.env,{DUNGEON_THEME:label,DUNGEON_SEED:String(seed),DUNGEON_SIZE:'Pequena'})
        const [p]=await party(t,label,false,'Dracula')
        for(const [style,team] of Object.entries(teams)){
            if(process.env.STYLES && !process.env.STYLES.split(',').includes(style))continue
            const point=await p.evaluate(setup,{names:team.slice(0,count),size,floor,seed,before})
            // Start walk before pumping: the scene keeps its physics, combat, AI and event loop, without drawing.
            const arrived=await p.evaluate(walk,{point,key:'gate',fixedStep:true}).then(()=>true,error=>{
                if(!error.message.includes('"hp":'))throw error
                return false
            })
            await p.evaluate(()=>{row.travelMs=s.combatClock.nowMs-started})
            if(arrived){
                await p.evaluate(()=>{
                    const e=s.expedition
                    e.use(s.party[0],e.gate)
                    e.action('ready')
                    if(e.phase!=='battle')throw Error('Gate failed')
                })
                await p.evaluate(pilot,0)
            }
            const result=await p.evaluate(async arrived=>{
                if(!arrived)return finish(h.active?'route-timeout':'fallen')
                const start=s.combatClock.nowMs
                await pump(()=>journey.result,10800)
                row.bossMs=s.combatClock.nowMs-start
                return finish(journey.result.phase)
            },arrived)
            console.log('MEASURE',JSON.stringify({before,style,...result}))
            assert.ok(result.travelMs>0 && Number.isFinite(result.travelDamage+result.bossDamage))
            assert.ok(['won','lost','fallen'].includes(result.outcome))
            assert.equal(result.bossMs>0,arrived)
        }
    })
}
