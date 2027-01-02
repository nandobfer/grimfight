import {it,expect,vi} from "vitest"
import {nest} from "../support/filomena"
const {AdventureSilk}=await import("../../src/game/systems/Adventure/Multiplayer/AdventureSilk")
it("filtra membros e pulsos; reconexão só reconstrói estado",()=>{
    const a=nest(),b=nest(),wire=new AdventureSilk()
    const actors=[a.u,a.enemy,a.add(),a.add(70)],guests=[b.u,b.enemy,b.add(),b.add(70)]
    a.u.setPoints(110)
    a.u.castAbility()
    wire.pulse(a.u,a.enemy,actors[2])
    wire.pulse(a.u,a.enemy,actors[3])
    const full=wire.capture(actors,[0,1,2],true)!
    expect(full[0].members).toEqual([1,2])
    expect(full[0].pulses).toEqual([])
    Object.defineProperty(b.scene,"isAdventureReplica",{value:true})
    const roll=vi.spyOn(b.u,"rollDestiny"),hit=vi.spyOn(b.enemy,"takeDamage")
    const observed=new Set(guests.slice(0,3))
    wire.apply(guests,observed,full,true)
    expect(b.u.evolution.points).toBe(110)
    const pulse=vi.spyOn(b.u.web!.fx,"pulse")
    const delta=wire.capture(actors,[0,1,2],false)!
    expect(delta[0].pulses).toEqual([[1,2]])
    wire.apply(guests,observed,delta,false)
    expect(pulse).toHaveBeenCalledOnce()
    wire.apply(guests,observed,full,true)
    b.u.landAttack()
    expect(b.u.castAbility()).toBe(false)
    expect(roll).not.toHaveBeenCalled()
    expect(hit).not.toHaveBeenCalled()
    expect(pulse).toHaveBeenCalledOnce()
})
