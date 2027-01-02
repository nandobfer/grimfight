import {expect,it,vi} from "vitest"
import {EventEmitter} from "node:events"
import {battle} from "../support/godric"
import type {Remulo} from "../../src/game/creature/classes/Remulo"
import {AdventureCombatState} from "../../src/game/systems/Adventure/AdventureCombatState"
import {pendingCombat,resumeCombat} from "../../src/game/systems/Adventure/Expedition/AdventurePendingCombat"
import {validMemory} from "../../src/game/creature/classes/remulo/GeneticMemory"
import {CombatThreatRegistry} from "../../src/game/systems/CombatThreats/CombatThreatRegistry"

function setup(){
    const {add,u,scene,enemy}=battle()
    const clock={nowMs:1}
    Object.assign(scene,{combatClock:clock,events:new EventEmitter()})
    Object.defineProperty(scene,"usesBoard",{value:false})
    const r=add("remulo") as Remulo
    r.adventureCombat=new AdventureCombatState(r,()=>{})
    return {u,r,scene,clock,enemy,combat:r.adventureCombat}
}
it("não reinicia uma sucção repetida na réplica e não abre interceptação local",()=>{
    const host=setup(),guest=setup()
    Object.defineProperty(guest.scene,"isAdventureReplica",{value:true})
    host.r.emit("suction",120,40)
    host.clock.nowMs+=50
    const rows=host.r.suctionState()
    guest.r.replicaVortex(true)
    guest.r.replicaSuction(rows)
    guest.clock.nowMs+=10
    guest.r.replicaSuction(rows)
    expect(guest.r.suctionState()).toEqual([{...rows[0],elapsed:60}])
    expect(CombatThreatRegistry.of(guest.scene).remaining(guest.r)).toBe(0)
    guest.r.replicaVortex(false)
    guest.clock.nowMs+=rows[0].duration
    guest.scene.events.emit("postupdate")
    expect(guest.r.suctionState()).toEqual([])
})
it("retoma vida máxima, rolagem, cursor, intervalo e vórtice sem sortear novamente",()=>{
    const {u,r,combat,clock}=setup()
    expect(r.prepareAssimilation(u)).toBeUndefined()
    combat.deadline=500
    u.adventureSeat="godric"
    u.id="first:player"
    vi.spyOn(r,"rollDestiny").mockReturnValue(16)
    r.prepareAssimilation(u)!()
    r.castAbility()
    r.memory.advance(r.memory.wait,false)
    clock.nowMs+=200
    const save=JSON.parse(JSON.stringify(pendingCombat(r,new Map([[r,r.id]]),clock.nowMs))).memory
    expect(validMemory(save)).toBe(true)
    const next=setup()
    const roll=vi.spyOn(next.r,"rollDestiny")
    next.r.restoreMemory(save)
    next.u.adventureSeat="godric"
    next.u.id="second:player"
    next.combat.deadline=500
    next.r.prepareAssimilation(next.u)!()
    expect(next.r.maxHealth).toBe(r.maxHealth)
    expect(next.r.captureMemory()).toEqual(save)
    expect(roll).not.toHaveBeenCalled()
    next.combat.deadline=next.clock.nowMs
    next.combat.advance()
    expect(next.r.memory.entries).toEqual([])
    expect(next.r.devouring).toBe(false)
})
it("mantém outro encontro independente e não permite conjuração da réplica",()=>{
    const {r,scene,enemy,combat}=setup()
    combat.deadline=1000
    Object.assign(enemy,{control:{engaged:true,encounterGroup:"outro"}})
    Object.assign(r,{control:{local:()=>false}})
    r.castAbility()
    expect(CombatThreatRegistry.of(scene).intercept(enemy,enemy)).toBe(false)
    r.target=enemy
    expect(CombatThreatRegistry.of(scene).intercept(enemy,enemy)).toBe(true)
    Object.defineProperty(scene,"isAdventureReplica",{value:true})
    expect(r.castAbility()).toBe(false)
    r.emit("disengaged")
})
it("restaura uma conjuração de Jacrost durante a sequência, sem relançá-la",()=>{
    const a=setup()
    a.combat.deadline=1000
    a.r.memory.entries.push({name:"jacrost",id:"npc:1",visual:"jacrost",placement:"back",roll:8,hp:10,ad:2,ap:3,casts:0})
    a.r.castAbility()
    Object.assign(a.clock,{frameDeltaMs:a.r.memory.wait})
    a.r.selfUpdate(1)
    const save=JSON.parse(JSON.stringify(pendingCombat(a.r,new Map([[a.r,a.r.id]]),1)))
    expect(save.replays[0].action.storm.impacted).toBe(false)
    const b=setup()
    b.combat.deadline=1000
    const cast=vi.spyOn(b.r,"castAbility")
    b.r.restoreMemory(save.memory)
    resumeCombat(b.r,save,new Map([[b.r.id,b.r]]))
    expect(b.r.casting).toBe(true)
    expect(cast).not.toHaveBeenCalled()
    expect(pendingCombat(b.r,new Map([[b.r,b.r.id]]),1).replays).toEqual(save.replays)
})
