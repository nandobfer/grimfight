import {expect,it,vi} from "vitest"
import {battle} from "../support/godric"
import type {Remulo} from "../../src/game/creature/classes/Remulo"
import {CombatClock} from "../../src/game/systems/CombatClock"
import {EventEmitter} from "node:events"

it("termina o golpe e reproduz três vezes sem perder o alvo resistente",()=>{
    const {scene,enemy,add,playAnimation,resolveProjectiles}=battle()
    const clock=new CombatClock()
    Object.assign(scene,{events:new EventEmitter(),combatClock:clock,audioDirector:undefined})
    const r=add("remulo") as Remulo
    const donor=add("abel")
    vi.spyOn(r,"rollDestiny").mockReturnValue(20)
    r.target=enemy
    const casts:number[]=[],starts:number[]=[],ends:number[]=[]
    const globalCast=vi.fn()
    scene.events.on("creature-cast",globalCast)
    r.on("cast",()=>{casts.push(clock.nowMs);expect(r.mana).toBe(0)})
    const step=()=>{
        const dt=clock.advance(50)
        r.update(clock.nowMs,dt)
    }
    step()
    expect(r.attacking).toBe(true)
    const hp=r.maxHealth
    const stats=()=>[r.maxHealth,r.attackDamage,r.abilityPower]
    const before=stats(),death=clock.nowMs
    donor.health=0
    donor.die()
    const registered=clock.nowMs,after=stats()
    expect(r.maxHealth).toBeCloseTo(hp+r.memory.entries[0].hp)
    const full:number[]=[]
    const gain=r.gainMana.bind(r)
    vi.spyOn(r,"gainMana").mockImplementation(value=>{
        const prev=r.mana
        gain(value)
        if(prev<r.maxMana&&r.mana===r.maxMana)full.push(clock.nowMs)
    })
    // Complete the first bar through regeneration during the ongoing swing.
    const rate=r.manaPerSecond
    r.manaPerSecond=r.maxMana*20
    step()
    r.manaPerSecond=rate
    expect(r.attacking).toBe(true)
    expect(r.mana).toBe(r.maxMana)
    const premature=casts.length
    playAnimation(r)
    resolveProjectiles()
    expect(enemy.health).toBeLessThan(enemy.maxHealth)
    for(let i=0;i<2000&&ends.length<3;i++){
        const current=r.memory.current
        step()
        if(!current&&r.memory.current)starts.push(clock.nowMs)
        if(current&&!r.memory.busy)ends.push(clock.nowMs)
        if(r.attacking){playAnimation(r);resolveProjectiles()}
        scene.events.emit("postupdate")
    }
    expect(registered).toBe(death)
    expect(after.every((n,i)=>n>before[i])).toBe(true)
    expect(full).toHaveLength(3)
    console.info({before,after,death,registered,full,casts,starts,ends})
    expect(ends).toHaveLength(3)
    expect(premature).toBe(0)
    expect(casts).toHaveLength(3)
    expect(globalCast).toHaveBeenCalledTimes(3)
    expect(starts).toHaveLength(3)
    for(let i=0;i<3;i++){
        expect(casts[i]).toBeLessThan(starts[i])
        expect(starts[i]).toBeLessThan(ends[i])
        if(i)expect(casts[i]).toBeGreaterThanOrEqual(ends[i-1])
    }
    expect(r.target).toBe(enemy)
    r.emit("disengaged")
})
