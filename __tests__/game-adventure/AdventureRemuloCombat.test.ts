import {expect,it,vi} from "vitest"
import {battle} from "../support/godric"
import type {Remulo} from "../../src/game/creature/classes/Remulo"
import {AdventureCombatState} from "../../src/game/systems/Adventure/AdventureCombatState"
import {AdventureController} from "../../src/game/systems/Adventure/AdventureController"
import {AdventureEncounter} from "../../src/game/systems/Adventure/AdventureEncounter"
import {AdventureCompanion} from "../../src/game/systems/Adventure/Party/AdventureCompanion"
import type {DungeonNavigation} from "../../src/game/systems/Adventure/Dungeon/DungeonNavigation"

it.each(["humano","companheiro"])("último sobrevivente sem mira: %s respeita a pausa e retoma com mana cheia",mode=>{
    const {scene,add,enemy,u}=battle()
    Object.defineProperty(scene,"usesBoard",{value:false})
    Object.assign(scene,{combatClock:{nowMs:1},audioDirector:undefined})
    const r=add("remulo") as Remulo
    const encounter=new AdventureEncounter("room","1")
    if(mode==="humano")r.control=new AdventureController(r,encounter,[])
    else {
        const nav={geo:{nearby:()=>[]}} as unknown as DungeonNavigation
        const companion=new AdventureCompanion(r,encounter,nav,0)
        companion.leader=u
        r.control=companion
    }
    Object.assign(enemy,{control:{encounterGroup:"A",engaged:true}})
    r.adventureCombat=new AdventureCombatState(r,()=>{})
    u.adventureCombat=new AdventureCombatState(u,()=>{})
    u.takeDamage(1e7,enemy,"normal")
    expect(r.memory.entries).toHaveLength(1)
    encounter.toggle()
    r.gainMana(r.maxMana)
    expect(r.devouring).toBe(false)
    encounter.toggle()
    r.regenMana(16)
    expect(r.devouring).toBe(true)
    expect(r.mana).toBe(0)
    r.emit("disengaged")
})

it.each([true,false])("morte antes do primeiro ataque: confronto local %s",local=>{
    const {scene,add,enemy,u}=battle()
    Object.defineProperty(scene,"usesBoard",{value:false})
    Object.assign(scene,{combatClock:{nowMs:1},audioDirector:undefined})
    const r=add("remulo") as Remulo
    Object.assign(r,{control:{local:()=>local,canCast:()=>true}})
    Object.assign(enemy,{control:{encounterGroup:"A",engaged:true}})
    r.adventureCombat=new AdventureCombatState(r,()=>{})
    u.adventureCombat=new AdventureCombatState(u,()=>{})
    const roll=vi.spyOn(r,"rollDestiny")
    u.takeDamage(1e7,enemy,"normal")
    expect(u.active).toBe(false)
    expect(r.memory.entries.length).toBe(Number(local))
    expect(r.adventureCombat.fighting).toBe(local)
    expect(roll).toHaveBeenCalledTimes(Number(local))
    if(local){
        expect(r.adventureCombat.contactGroup).toBe("A")
        r.gainMana(r.maxMana)
        expect(r.devouring).toBe(true)
    }
    r.emit("disengaged")
})
