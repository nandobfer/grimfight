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

async function setup({names, floor, size, seed, before, humans}) {
    const {AdventureRoster} = await import('/src/game/systems/Adventure/Expedition/AdventurePersistence.ts')
    const {gain, entryProgress} = await import('/src/game/systems/Adventure/Expedition/AdventureExperience.ts')
    const {progression} = await import('/src/game/systems/Adventure/Expedition/AdventureBalance.ts')
    const {heroRange}=await import('/src/game/systems/Adventure/Lobby/AdventureHeroCatalog.ts')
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
    s.roster.lineup=names.slice(humans)
    if(humans>1){
        // Run the authoritative multiplayer scene locally. The other seats submit normal input packets.
        const {AdventureSession}=await import('/src/game/systems/Adventure/Multiplayer/AdventureSession.ts')
        const session=s.session=new AdventureSession(()=>{})
        session.roster=s.roster
        session.lobby.config=s.settings
        session.lobby.attempt='matrix'
        session.lobby.members=names.slice(0,humans).map((hero,i)=>({id:i?'player'+i:'host',slot:i+1,hero,ready:true,online:true}))
    } else s.session=undefined
    s.reload()
    for(let i=0;i<5;i++)frame()
    if(humans>1){
        const session=s.session
        for(const p of s.party.slice(1))session.receive(p.encounter.playerId,{kind:'loaded',attempt:'matrix',data:session.loaded.get('host')},false)
        frame()
        if(s.loading)throw Error('Session did not start')
        for(const p of s.party.slice(1)){
            const u=p.unit,trail=[]
            let sequence=0
            const steer=()=>{
                if(!u.active)return
                const last=trail.at(-1)
                if(!last || Math.hypot(last.x-h.x,last.y-h.y)>32)trail.push({x:h.x,y:h.y})
                const gap=t=>Math.hypot(t.x-u.x,t.y-u.y)
                while(trail.length && gap(trail[0])<28)trail.shift()
                const enemy=s.enemyTeam.getChildren(true).filter(t=>t.active && t.visible && u.control.local(t)).sort((a,b)=>gap(a)-gap(b))[0]
                const target=enemy || trail[0]
                const move=target && gap(target)>(enemy?u.calculateAttackRange()*.8:24)
                const distance=enemy && gap(enemy)
                const cmd={encounterId:'matrix',playerId:p.encounter.playerId,sequence:++sequence,aimSource:'mouse',
                    aimX:distance?(enemy.x-u.x)/distance:0,aimY:distance?(enemy.y-u.y)/distance:0,
                    moveX:move?(target.x-u.x)/gap(target):0,moveY:move?(target.y-u.y)/gap(target):0}
                session.onPacket(cmd.playerId,{kind:'input',data:[cmd,960,540,p.epoch]},true)
                if(distance && p.encounter.command===cmd && Math.abs(Math.hypot(cmd.aimX,cmd.aimY)-1)>1e-6)
                    throw Error(`Invalid aim: ${u.name}`)
            }
            s.events.on('preupdate',steer)
            s.events.once('shutdown',()=>s.events.off('preupdate',steer))
        }
    }
    for(const [view,key] of [[s.rig,'update'],[s.lighting,'sync'],[s.fog,'sync'],[s.minimap,'sync'],[s.autosave,'tick']])view[key]=()=>{}
    // Prior floors only: boss and half of the common encounter budget. No claims on this floor.
    let xp=entryProgress()
    for(let i=1;i<floor;i++)xp=gain(xp,Math.round((progression.boss+progression.budget/2)*(1+progression.growth*(i-1))))
    const units=[...s.party.map(p=>p.unit),...Array.from(s.formation.npc.values(),n=>n.unit)]
    const group=s.expedition.floorGroup
    if(group.humans.length!==humans || group.npcs.length!==names.length-humans)throw Error('Incorrect difficulty group')
    if(units.map(u=>u.name).join()!==names.join() || s.floor!==floor)throw Error('Unexpected starting lineup')
    if(floor>1){
        const {advanceParty}=await import('/src/game/systems/Adventure/Party/AdventureRecruitment.ts')
        s.formation.experience.sync(xp)
        for(const serial of s.formation.npc.keys())s.formation.experience.join(serial,xp)
        advanceParty(xp.level,units.slice(0,humans),units.slice(humans).map(unit=>({unit,level:xp.level})))
        for(const unit of units){
            s.economy.gear.rebuild(unit)
            unit.health=unit.maxHealth
            if(unit.level!==xp.level || unit.health<unit.baseMaxHealth)throw Error('Invalid entry profile')
        }
    }
    const start=s.combatClock.nowMs
    const ranged=new Map(s.party.slice(1).filter(p=>heroRange(p.unit.baseAttackRange)!=='melee').map(p=>[p.unit,0]))
    // Observe actual HP loss, including lethal hits (which skip dealt-damage).
    if(ranged.size)for(const enemy of s.enemyTeam.getChildren()){
        const original=enemy.takeDamage
        enemy.takeDamage=function(damage,attacker,...args){
            const eligible=ranged.has(attacker) && attacker.active && s.encounter.phase==='playing' &&
                s.state==='fighting' && attacker.control.local(this)
            const hp=this.health
            const result=original.call(this,damage,attacker,...args)
            if(eligible && this.health<hp)ranged.set(attacker,ranged.get(attacker)+hp-Math.max(0,this.health))
            return result
        }
        s.events.once('shutdown',()=>{enemy.takeDamage=original})
    }
    window.row={theme:s.settings.theme,seed,size,floor,humans,npcs:names.length-humans,party:names.join('+'),level:xp.level,boss:s.expedition.ruler.name,
        travelDamage:0,bossDamage:0,falls:0,travelMs:0,bossMs:0}
    s.events.on('adventure-impact',(unit,type,damage)=>{
        if(units.includes(unit))row[s.expedition.phase==='battle'?'bossDamage':'travelDamage']+=damage
    })
    for(const u of units)u.on('died',()=>row.falls++)
    window.finish=outcome=>{
        if(s.party.slice(1).some(p=>!p.ack))throw Error('Remote input not processed')
        const rangedGuestHP=Array.from(ranged,([u,damage])=>`${u.name}:${damage.toFixed(2)}`).join('|')
        return {...row,outcome,survivors:units.filter(u=>u.active).length,xp:s.formation.experience.progress.total-xp.total,rangedGuestHP}
    }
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
            const groups=process.env.GROUPS_MATRIX?[[1,3],[2,3],[1,6],[2,6],[3,6],[4,6]]:[[1,count]]
            for(const [humans,total] of groups)await measure(p,team,style,humans,total)
        }
        async function measure(p,team,style,humans,total){
            const point=await p.evaluate(setup,{names:team.slice(0,total),size,floor,seed,before,humans})
            // Start walk before pumping: the scene keeps its physics, combat, AI and event loop, without drawing.
            const arrived=await p.evaluate(walk,{point,key:'gate',fixedStep:true}).then(()=>true,error=>{
                if(!error.message.includes('"hp":'))throw error
                return false
            })
            await p.evaluate(()=>{row.travelMs=s.combatClock.nowMs-started})
            const available=arrived && await p.evaluate(()=>s.party.every(p=>p.unit.active))
            if(available){
                await p.evaluate(()=>{
                    const e=s.expedition
                    e.use(s.party[0],e.gate)
                    e.action('ready')
                    for(const p of s.party.slice(1))e.vote(p.encounter.playerId,[e.flow.revision,'ready'])
                    if(e.phase!=='battle')throw Error('Gate failed')
                })
                await p.evaluate(pilot,0)
            }
            const result=await p.evaluate(async ({arrived,available})=>{
                if(!arrived)return finish(h.active?'route-timeout':'fallen')
                if(!available)return finish('ally-fallen')
                const start=s.combatClock.nowMs
                await pump(()=>journey.result || s.expedition.phase==='lost',s.party.length>1?27000:10800)
                row.bossMs=s.combatClock.nowMs-start
                return finish(s.expedition.phase==='lost'?'lost':journey.result.phase)
            },{arrived,available})
            console.log('MEASURE',JSON.stringify({before,style,...result}))
            // Jadis is the first guest in every ranged group. Keep zero damage in the
            // measurements for other guests (a support can shield or freeze without a hit).
            if(style==='ranged' && humans>1){
                const damage=Object.fromEntries(result.rangedGuestHP.split('|').map(hit=>hit.split(':')))
                assert.ok(Number(damage.jadis)>0,`No confirmed ranged guest damage: ${result.rangedGuestHP}`)
            }
            assert.ok(result.travelMs>0 && Number.isFinite(result.travelDamage+result.bossDamage))
            assert.ok(['won','lost','fallen','ally-fallen'].includes(result.outcome))
            assert.equal(result.bossMs>0,available)
        }
    })
}
