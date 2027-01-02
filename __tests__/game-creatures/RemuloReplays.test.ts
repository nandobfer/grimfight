import {afterEach,expect,it,vi} from "vitest"
import {battle} from "../support/godric"
import {active} from "../../src/game/creature/classes/remulo/GeneticMemory"
import {pendingCombat} from "../../src/game/systems/Adventure/Expedition/AdventurePendingCombat"
import {replayFields} from "../../src/game/creature/classes/remulo/GeneticMemory"
import type {Remulo} from "../../src/game/creature/classes/Remulo"
import type {Creature} from "../../src/game/creature/Creature"
import {EventBus} from "../../src/game/tools/EventBus"
import {ECLIPSE_SHIELD_DURATION_MS} from "../../src/game/creature/classes/luna/LunaAspects"
import {DivineFervor} from "../../src/game/objects/StatusEffect/DivineFervor"
import {fervor} from "../../src/game/objects/StatusEffect/FervorState"
import {EventEmitter} from "node:events"
import {CombatClock} from "../../src/game/systems/CombatClock"

afterEach(()=>vi.unstubAllGlobals())
it("reutiliza Penitência e Empunhadura Dupla sem consumir duas vezes o sacrifício",()=>{
    const {add,scene,enemy}=battle()
    const clock={nowMs:1,frameDeltaMs:0}
    Object.assign(scene,{combatClock:clock})
    const r=add("remulo") as Remulo
    r.manaPerSecond=0
    r.target=enemy
    for(const name of ["abel","kirido"])r.memory.entries.push({name,id:name,placement:"front",visual:name,hp:0,ad:0,ap:0,casts:0,roll:1})
    const advance=()=>{
        clock.frameDeltaMs=r.memory.wait
        clock.nowMs+=clock.frameDeltaMs
        r.selfUpdate(clock.frameDeltaMs)
    }
    for(let i=0;i<2;i++){
        const hp=r.health,shield=r.shield
        expect(r.castAbility()).toBe(true)
        advance()
        expect(r.health).toBeLessThan(hp)
        expect(r.shield-shield).toBeCloseTo(hp-r.health)
        advance()
        expect(r.memory.entries[1].dual).toBeGreaterThan(0)
        const hits=vi.spyOn(r,"onAttackLand")
        const damage=vi.spyOn(enemy,"takeDamage")
        r.attacking=true
        expect(r.getAttackingAnimation()).toBe("attacking1")
        r.landAttack()
        expect(hits).toHaveBeenCalledTimes(1)
        r.followUpHit()
        expect(hits).toHaveBeenCalledTimes(2)
        r.attacking=false
        expect(damage.mock.calls.some(c=>c[2]==="holy")).toBe(true)
        expect(r.memory.entries[0].armed).toBe(false)
        hits.mockRestore()
        damage.mockRestore()
        advance()
        expect(r.memory.busy).toBe(false)
        clock.nowMs+=r.captureMemory().vortex
    }
    r.emit("disengaged")
})
function single(name:string){
    const arena=battle()
    const clock={nowMs:1,frameDeltaMs:0}
    Object.assign(arena.scene,{combatClock:clock,events:new EventEmitter(),audioDirector:undefined})
    const r=arena.add("remulo") as Remulo
    if(name==="bolor")Object.assign(r,{anims:{isPlaying:false}})
    r.target=arena.enemy
    r.manaPerSecond=0
    r.memory.entries.push({name,id:name,placement:"front",visual:name,hp:0,ad:0,ap:0,casts:0,roll:1})
    const advance=()=>{
        clock.frameDeltaMs=r.memory.wait
        clock.nowMs+=clock.frameDeltaMs
        r.selfUpdate(clock.frameDeltaMs)
    }
    const cast=()=>{expect(r.castAbility()).toBe(true);advance()}
    return {...arena,r,clock,advance,cast}
}
it.each(["freeze","range","control","valid"])("revalida Aurora no quadro seguinte: %s",mode=>{
    const {r,enemy,cast,advance}=single("kirido")
    cast()
    advance()
    const hits=vi.spyOn(r,"onAttackLand")
    r.startAttack()
    const key=r.animator.keyFor("attacking1")
    const frame=(index:number)=>r.emit("animationupdate",{key},{index})
    frame(r.animator.impactFrame("attacking1"))
    expect(hits).toHaveBeenCalledTimes(1)
    if(mode==="freeze")Object.assign(r,{frozen:true})
    if(mode==="range")enemy.setPosition(10000,0)
    if(mode==="control")Object.assign(r,{control:{validFollowUp:()=>false}})
    frame(7)
    expect(hits).toHaveBeenCalledTimes(mode==="valid"?2:1)
    r.emit("disengaged")
})
it("os cortes reproduzidos de Rukia e os básicos recebidos não plantam esporos",()=>{
    const {r,enemy,scene,cast,advance}=single("bolor")
    const memory=r.memory.entries[0]
    memory.spores=[]
    r.memory.entries.push({...memory,id:"rukia",name:"rukia",visual:"rukia",spores:undefined})
    const cuts:{onComplete():void}[]=[]
    Object.assign(scene.tweens,{chain:(config:{onStart():void;onStop():void})=>({
        add:(list:typeof cuts)=>cuts.push(...list),play:config.onStart,stop:config.onStop,
    })})
    enemy.onAttackLand("normal",r)
    expect(memory.spores).toEqual([])
    const before=enemy.health
    const hit=vi.spyOn(r,"onHit")
    cast()
    advance()
    expect(cuts.length).toBeGreaterThan(0)
    cuts[0].onComplete()
    expect(hit).toHaveBeenCalledWith(enemy)
    expect(enemy.health).toBeLessThan(before)
    expect(enemy.health).toBeGreaterThan(0)
    expect(memory.spores).toEqual([])
    scene.events.emit("gamestate","idle")
    r.emit("disengaged")
    EventBus.emit("gamestate","idle")
})
it("assimila Bolor sem colônias e planta o primeiro esporo no impacto do orbe",()=>{
    const {add,scene,enemy,resolveProjectiles}=battle()
    const clock={nowMs:1,frameDeltaMs:0}
    Object.assign(scene,{combatClock:clock,events:new EventEmitter(),audioDirector:undefined})
    const r=add("remulo") as Remulo
    Object.assign(r,{anims:{isPlaying:false}})
    const donor=add("bolor")
    donor.health=0
    donor.die()
    const memory=r.memory.entries[0]
    expect(memory.name).toBe("bolor")
    expect(memory.spores).toEqual([])
    r.health/=2
    r.target=enemy
    r.landAttack()
    expect(memory.spores).toEqual([])
    resolveProjectiles()
    expect(memory.spores).toEqual([{target:enemy.id,count:1}])
    const before=r.health,victim=enemy.health
    expect(r.castAbility()).toBe(true)
    clock.frameDeltaMs=r.memory.wait
    clock.nowMs+=clock.frameDeltaMs
    r.selfUpdate(clock.frameDeltaMs)
    expect(enemy.health).toBeLessThan(victim)
    expect(r.health).toBeGreaterThan(before)
    expect(memory.spores).toEqual([])
    r.emit("disengaged")
    EventBus.emit("gamestate","idle")
})
it("Colheita usa um novo contato no mesmo hospedeiro no próximo ciclo",()=>{
    const {r,enemy,cast,advance,clock,resolveProjectiles}=single("bolor")
    r.health/=2
    r.memory.entries[0].spores=[{target:enemy.id,count:1}]
    for(let i=0;i<2;i++){
        const hp=r.health,victim=enemy.health
        cast()
        expect(enemy.health).toBeLessThan(victim)
        expect(r.health).toBeGreaterThan(hp)
        expect(r.memory.entries[0].spores).toEqual([])
        advance()
        clock.nowMs+=r.captureMemory().vortex
        if(!i){r.landAttack();resolveProjectiles()}
    }
    const hp=enemy.health
    cast()
    expect(enemy.health).toBe(hp)
    r.emit("disengaged")
    EventBus.emit("gamestate","idle")
})
it("Eclipse expira uma só vez e preserva o escudo anterior",()=>{
    const {r,clock,cast,scene}=single("luna")
    r.gainShield(30)
    const before=r.shield
    cast()
    expect(r.shield).toBeGreaterThan(before)
    clock.nowMs+=ECLIPSE_SHIELD_DURATION_MS
    for(let i=0;i<4;i++){
        scene.events.emit("preupdate")
        expect(r.shield).toBe(before)
        clock.nowMs++
    }
    r.emit("disengaged")
})
it("encerra Fervor ao desengajar antes do primeiro básico seguinte",()=>{
    const {r,enemy,cast}=single("godric")
    const speed=r.attackSpeed
    cast()
    DivineFervor.current(r)!.update(fervor.prayer)
    expect(r.attackSpeed).toBeGreaterThan(speed)
    const damage=vi.spyOn(enemy,"takeDamage")
    r.onAttackLand("normal",enemy)
    expect(damage.mock.calls.some(c=>c[2]==="holy")).toBe(true)
    r.emit("disengaged")
    expect(r.attackSpeed).toBeCloseTo(speed)
    damage.mockClear()
    r.onAttackLand("normal",enemy)
    expect(damage.mock.calls.map(c=>c[2])).toEqual(["normal"])
    EventBus.emit("gamestate","idle")
})
function arenaForReplay(name:string){
    const listeners=EventBus.listenerCount("gamestate")
    const {add,enemy,scene,playAnimation}=battle()
    Object.assign(scene,{combatClock:{nowMs:1,frameDeltaMs:350},audioDirector:undefined,walls:{getChildren:()=>[]}})
    Object.assign(scene.playerTeam.minions,{activeTraits:[]})
    Object.assign(Phaser.Math,{Easing:{Quadratic:{Out:(v:number)=>v*(2-v)}},Linear:(a:number,b:number,t:number)=>a+(b-a)*t})
    Object.assign(Phaser.Math.RND,{frac:()=>.5})
    Object.assign(Phaser.Math.Angle,{RotateTo:(_a:number,b:number)=>b})
    if(name==="melisandre")vi.stubGlobal("Phaser",new Proxy(Phaser,{get:(p,k)=>k==="Utils"?{Array:{Shuffle:(a:unknown[])=>a}}:Reflect.get(p,k)}))
    const r=add("remulo") as Remulo
    Object.assign(r,{frame:{name:"idle"},anims:{stop:vi.fn(),play:vi.fn(),get:()=>undefined}})
    r.target=enemy
    r.manaPerSecond=0
    r.health/=2
    return {listeners,add,r,scene,enemy,playAnimation}
}
it.each(active)("inicia e encerra %s sem trocar o combatente",name=>{
    const {listeners,r,scene,enemy}=arenaForReplay(name)
    r.memory.entries.push({id:name,name,visual:name,placement:"back",hp:1,ad:1,ap:1,casts:0,roll:20})
    const original=[r.team,r.id,r.name,r.level,r.mana,r.items,r.control]
    expect(r.castAbility()).toBe(true)
    r.selfUpdate(350)
    expect(r.memory.current?.name).toBe(name)
    const ids=new Map<Creature,string>([[r,r.id],[enemy,enemy.id]])
    r.bindReplayIds(ids,r.id)
    const snapshot=pendingCombat(r,ids,1)
    for(const row of snapshot.replays??[])for(const key of Object.keys(row.action))
        expect(replayFields[name]).toContain(key)
    expect(JSON.stringify(snapshot)).toBeTruthy()
    r.emit("disengaged")
    expect([r.team,r.id,r.name,r.level,r.mana,r.items,r.control]).toEqual(original)
    scene.events.emit("gamestate","idle")
    EventBus.emit("gamestate","idle")
    scene.events.emit("shutdown")
    for(const unit of [...scene.playerTeam.getChildren(true),...scene.enemyTeam.getChildren(true)])unit.destroy()
    expect(EventBus.listenerCount("gamestate")).toBe(listeners)
})

it.each(active.flatMap(name=>[false,true].map(lost=>({name,lost}))))("duas sequências: $name, perde alvo: $lost",({name,lost})=>{
    const {r,scene,enemy,add,playAnimation}=arenaForReplay(name)
    Object.assign(Phaser.Math,{Interpolation:{SmoothStep:(_:number,_a:number,b:number)=>b}})
    const clock=new CombatClock()
    const events=new EventEmitter()
    const register=events.on.bind(events)
    Object.assign(events,{on:(event:string,fn:(...args:unknown[])=>void,context?:object)=>register(event,context?fn.bind(context):fn)})
    Object.assign(scene,{combatClock:clock,events,children:{list:[]}})
    Object.assign(scene.grid,{cellW:64,cellH:64})
    const jobs=new Set<()=>void>()
    const timers=new Map<()=>void,number>()
    Object.assign(scene.time,{delayedCall:(delay:number,callback:()=>void)=>{
        const due=clock.nowMs+delay
        timers.set(callback,due)
        return {remove:()=>timers.delete(callback),getRemaining:()=>Math.max(0,due-clock.nowMs)}
    }})
    type Animation={onStart?():void;onUpdate?(t:unknown):void;onComplete?():void;onStop?():void}
    Object.assign(scene.tweens,{
        addCounter:(config:Animation)=>{
            const t={getValue:()=>1,progress:1,stop:()=>jobs.delete(finish),remove:()=>jobs.delete(finish)}
            function finish(){config.onUpdate?.(t);config.onComplete?.()}
            jobs.add(finish)
            return t
        },
        chain:(config:Animation)=>{
            const cuts:Animation[]=[]
            return {add:(list:Animation[])=>cuts.push(...list),stop:config.onStop,play:()=>{
                config.onStart?.()
                jobs.add(()=>{for(const c of cuts)c.onComplete?.();config.onComplete?.()})
            }}
        },
    })
    const donor=add(name)
    donor.stance="back"
    donor.health=0
    donor.die()
    const cast=vi.fn()
    r.on("cast",cast)
    try{
        for(let round=1;round<=2;round++){
            r.gainMana(r.maxMana)
            expect(cast).toHaveBeenCalledTimes(round)
            if(round===2&&lost){
                enemy.active=false
                r.target=undefined
            }
            let started=false
            for(let i=0;i<150&&r.memory.busy;i++){
                const dt=clock.advance(100)
                for(const [fn,due] of timers)if(due<=clock.nowMs){timers.delete(fn);fn()}
                events.emit("update",clock.nowMs,dt)
                r.update(clock.nowMs,dt)
                if(r.attacking)playAnimation(r)
                if(r.memory.current?.name===name)started=true
                for(const job of [...jobs]){jobs.delete(job);job()}
                events.emit("postupdate")
            }
            expect(started).toBe(true)
            if(name==="abel"||name==="maximus")expect(r.shield).toBeGreaterThan(0)
            if(name==="kirido")expect(r.memory.entries[0].dual).toBeGreaterThan(0)
            if(name==="godric")expect(DivineFervor.current(r)).toBeDefined()
            expect([r.memory.busy,r.casting,r.manaLocked,r.attackLocked,r.moveLocked]).toEqual([false,false,false,false,false])
            clock.advance(r.captureMemory().vortex)
            events.emit("postupdate")
        }
    }finally{
        r.emit("disengaged")
        events.emit("gamestate","idle")
        EventBus.emit("gamestate","idle")
        events.emit("shutdown")
        for(const unit of [...scene.playerTeam.getChildren(true),...scene.enemyTeam.getChildren(true)]){
            for(const status of unit.statusEffects)status.expire()
            unit.destroy()
        }
    }
})
