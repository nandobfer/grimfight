import {expect,it,vi} from "vitest"
import {battle} from "../support/godric"
import {CombatClock} from "../../src/game/systems/CombatClock"
import type {Remulo} from "../../src/game/creature/classes/Remulo"
import {Replay} from "../../src/game/creature/classes/remulo/Replay"

it("a interrupção da memória preserva um bloqueio de movimento prévio",()=>{
    const {add}=battle()
    const r=add("remulo") as Remulo
    const replay=new Replay(r,{name:"jadis",id:"1",visual:"jadis",roll:10,hp:1,ad:1,ap:1,casts:0,placement:"back"})
    r.moveLocked=true
    replay.actor.startChanneling()
    expect(r.manaLocked).toBe(true)
    replay.dispose()
    expect([r.moveLocked,r.attackLocked,r.manaLocked]).toEqual([true,false,false])
})

it("preserva mana cheia e novas memórias até a liberação, sem depender de outro golpe",()=>{
    const {scene,add,u,enemy}=battle()
    const clock=new CombatClock()
    Object.assign(scene,{combatClock:clock})
    const r=add("remulo") as Remulo
    r.target=enemy
    const cast=vi.fn()
    r.on("cast",cast)
    const donors=[add("lizwan"),add("bolor"),add("abel")]
    for(const donor of donors){donor.health=0;donor.die()}
    r.gainMana(r.maxMana)
    expect(r.memory.phase(false)).toBe("Preparação")
    const step=(delta:number)=>{
        clock.advance(delta)
        r.update(clock.nowMs,delta)
    }
    step(r.memory.wait)
    expect(r.memory.current?.name).toBe("lizwan")
    u.health=0
    u.die()
    expect(r.getAbilityDescription()).toContain("Próxima conjuração")
    r.gainMana(r.maxMana)
    expect(r.mana).toBe(r.maxMana)
    r.frozen=true
    const delay=r.memory.wait
    step(r.captureMemory().vortex)
    expect(r.memory.wait).toBe(delay)
    r.frozen=false
    step(delay)
    expect(r.memory.current?.name).toBe("bolor")
    step(r.memory.wait)
    expect(r.memory.current?.name).toBe("abel")
    expect(r.shield).toBeGreaterThan(0)
    expect(cast).toHaveBeenCalledOnce()
    step(r.memory.wait)
    expect(cast).toHaveBeenCalledTimes(2)
    expect(r.memory.limit).toBe(4)
    expect(r.mana).toBe(0)
    r.emit("disengaged")
})
