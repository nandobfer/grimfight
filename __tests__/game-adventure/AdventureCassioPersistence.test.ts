import { expect, it, vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { __esModule: true },
            { get: (o, k) => (k === "default" ? runtime : k in o ? Reflect.get(o, k) : Reflect.get(runtime, k)), has: () => true },
        ),
)
import { adventure, observeRites } from '../support/cassioArena'
import { rangedActions, restoreRanged } from "../../src/game/systems/Adventure/Expedition/AdventureA09Snapshot"
import { validActions } from "../../src/game/systems/Adventure/Expedition/AdventureA09Validation"
import { rites } from "../../src/game/creature/classes/LastRites"
import { flights, launch, pendingCombat, resumeCombat } from "../../src/game/systems/Adventure/Expedition/AdventurePendingCombat"
import { Nightedge } from "../../src/game/systems/Items/completed/Nightedge"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { CassioBolt } from "../../src/game/objects/Projectile/CassioBolt"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
it("restores the distant survivor independently of the current attack target",()=>{
    function room(){
        const a=adventure()
        const far=a.addEnemy(MonsterRegistry.create("skeleton",a.scene),460,100)
        far.control=a.t.control
        far.maxHealth=10000
        far.health=5000
        far.moveLocked=true
        a.encounter.submit({encounterId:"room",playerId:"guest",sequence:1,moveX:0,moveY:0,aimX:0,aimY:0,aimSource:"mouse"})
        a.control.prepare({x:0,y:0,width:600,height:600},"cassio")
        return {...a,far}
    }
    const a=room()
    a.charge()
    a.frame(rites.hidden)
    a.frame(rites.exposed)
    expect(a.u.target).toBe(a.t)
    expect(a.u.priorityTarget).toBe(a.far)
    const save=structuredClone(pendingCombat(a.u,new Map([[a.t,"near"],[a.far,"far"]]),0))
    expect(validActions(save.ranged!,"cassio",new Set(["near","far"]),()=>true)).toBe(true)
    expect(validActions(save.ranged!,"cassio",new Set(["near"]),()=>true)).toBe(false)
    const b=room()
    b.u.target=b.t
    const units=new Map([["near",b.t],["far",b.far]])
    resumeCombat(b.u,save,units)
    expect(b.u.ritual).toBeUndefined()
    expect(b.u.target).toBe(b.t)
    expect(b.u.priorityTarget).toBe(b.far)
    b.u.teleportTo(320,100)
    b.frame(1)
    expect(b.u.target).toBe(b.far)
    Object.assign(b.far.control!,{encounterGroup:"other"})
    resumeCombat(b.u,save,units)
    expect(b.u.priorityTarget).toBeUndefined()
})
it.each(["exposed","returned"])("preserves Night Edge before and after restoring %s",phase=>{
    const a=adventure()
    const clock=new CombatClock()
    a.scene.combatClock=clock
    const advance=(ms:number)=>{clock.advance(ms);a.frame(ms)}
    const item=new Nightedge(a.scene,undefined,true)
    item.expedition={spent:false,preview:false,elapsed:0,hits:0}
    item.applyModifier(a.u)
    for(let i=0;i<300 && !a.u.ritual;i++)advance(50)
    expect(a.u.ritual?.phase).toBe("hidden")
    advance(rites.hidden)
    a.t.target=a.u
    a.u.takeDamage(a.u.maxHealth,a.t,"true")
    expect(item.expedition.spent).toBe(true)
    expect(a.t.target).toBeUndefined()
    const until=a.u.targeting.untargetableUntil
    if(phase==="returned")advance(rites.exposed)
    const saved=pendingCombat(a.u,new Map([[a.t,"foe"]]),clock.nowMs)
    expect(saved.hidden).toBeGreaterThan(0)
    expect(saved.hidden).toBe(until-clock.nowMs)
    const b=adventure()
    b.scene.combatClock=new CombatClock()
    b.u.teleportTo(a.u.x,a.u.y)
    resumeCombat(b.u,saved,new Map([["foe",b.t]]))
    for(const arena of [a,b]){
        const tick=(ms:number)=>{arena.scene.combatClock.advance(ms);arena.frame(ms)}
        expect(arena.u.canBeTargeted).toBe(false)
        if(phase==="exposed"){
            tick(rites.exposed)
            expect(arena.u.canBeTargeted).toBe(false)
        }
        tick(saved.hidden-(phase==="exposed"?rites.exposed:0)-1)
        expect(arena.u.ritual).toBeUndefined()
        expect(arena.u.canBeTargeted).toBe(false)
        tick(1)
        expect(arena.u.canBeTargeted).toBe(true)
        tick(1)
        expect(arena.u.canBeTargeted).toBe(true)
    }
})
it.each(["hidden","exposed"])("resumes blocked %s without another Echo Tempest",phase=>{
    function room(){
        const a=adventure()
        const meter=observeRites(a,true)
        a.walls.push({x:150,y:0,width:15,height:98},{x:150,y:102,width:15,height:400})
        return {...a,...meter}
    }
    const a=room()
    a.charge()
    expect(a.total("Echo Tempest")).toBeGreaterThan(0)
    if(phase==="exposed") a.frame(rites.hidden)
    a.frame(15)
    const action=structuredClone(rangedActions(a.u,new Map([[a.t,"foe"]])))!
    const b=room()
    const cast=vi.fn()
    b.u.on("cast",cast)
    b.t.health=a.t.health
    const hp=b.t.health
    restoreRanged(b.u,action,new Map([["foe",b.t]]))
    expect(b.u.ritual?.victim).toBe(b.t)
    expect(b.u.ritual?.group).toBe("pack")
    expect(b.u.ritual?.impact).toEqual(a.u.ritual?.impact)
    expect(b.u.remainingRite).toBeCloseTo(a.u.remainingRite)
    const remaining=b.u.remainingRite
    b.frame(remaining-1)
    expect(b.t.health).toBe(hp)
    b.frame(1)
    if(phase==="hidden"){
        expect(b.t.health).toBeLessThan(hp)
        expect(b.u).toMatchObject({x:100,y:100,visible:true,casting:true})
        expect(b.u.ritual?.impact).toEqual({x:b.t.x,y:b.t.y})
        expect(b.labels.at(-1)?.layers.map(l=>l.text)).toEqual(Array(2).fill(String(Math.round(hp-b.t.health))))
        b.frame(rites.exposed)
    } else expect(b.t.health).toBe(hp)
    expect(b.total(b.u.abilityName)).toBeCloseTo(hp-b.t.health)
    expect(b.total("Echo Tempest")).toBe(0)
    expect(cast).not.toHaveBeenCalled()
    expect(b.u.priorityTarget).toBe(b.t)
    expect(b.u).toMatchObject({x:100,y:100,visible:true,casting:false})
})
it.each(["hidden","exposed"])("resumes %s without republishing or replaying damage",phase=>{
    const a=adventure()
    a.charge()
    if(phase==="exposed")a.frame(rites.hidden)
    a.frame(15)
    const action=structuredClone(rangedActions(a.u,new Map([[a.t,"foe"]])))!
    expect(validActions(action,"cassio",new Set(["foe"]),()=>true)).toBe(true)
    expect(validActions(action,"cassio",new Set(),()=>true)).toBe(false)
    const b=adventure()
    const hit=vi.spyOn(b.t,"takeDamage"), cast=vi.fn()
    b.u.on("cast",cast)
    b.u.teleportTo(a.u.x,a.u.y)
    restoreRanged(b.u,action,new Map([["foe",b.t]]))
    expect(b.u.ritual?.phase).toBe(phase)
    b.frame(b.u.remainingRite-1)
    expect(hit).not.toHaveBeenCalled()
    b.frame(2)
    b.frame(rites.exposed)
    expect(hit).toHaveBeenCalledTimes(phase==="hidden"?1:0)
    expect(cast).not.toHaveBeenCalled()
    expect(b.u.casting).toBe(false)
})
it("restores a flying bolt only with its registered victim",()=>{
    const a=adventure()
    const shots:CassioBolt[]=[]
    Object.assign(a.scene,{projectiles:{add:(s:CassioBolt)=>shots.push(s),getChildren:()=>shots}})
    a.u.target=a.t
    a.u.landAttack()
    const saved=flights(new Map([[a.u,"cassio"],[a.t,"foe"]]),a.scene)
    expect(saved).toMatchObject([{kind:"cassio",intended:"foe"}])
    launch(saved,new Map([["cassio",a.u]]))
    expect(shots).toHaveLength(1)
    launch(saved,new Map([["cassio",a.u],["foe",a.t]]))
    expect(shots).toHaveLength(2)
    expect(shots[1].intendedTarget).toBe(a.t)
    for(const shot of shots)shot.destroy()
})
