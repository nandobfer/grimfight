import { expect, it, vi } from "vitest"
import type { Creature } from "../../src/game/creature/Creature"
import { BestiaryMovement } from "../../src/game/systems/Audio/BestiaryMovement"
import { BestiaryMetrics } from "../../src/game/systems/Audio/BestiaryMetrics"

it("confirma distância percorrida e cadência de combate; ignora saltos, réplica e controles",()=>{
    const movement=new BestiaryMovement()
    const emit=vi.fn()
    const scene={state:"fighting",audioDirector:{emit},combatClock:{nowMs:0},isAdventureReplica:false}
    const u={scene,name:"armored_skeleton",active:true,x:0,y:0,moving:true,body:{velocity:{x:100,y:0}},frozen:false}
    function step(x:number,ms=100) {
        u.x=x
        scene.combatClock.nowMs+=ms
        movement.update(u as unknown as Creature)
    }
    step(0);step(0);step(300);step(310)
    expect(emit).not.toHaveBeenCalled()
    step(320);step(330);step(340)
    expect(emit.mock.calls.map(c=>c[0])).toEqual(["stepPlate"])
    step(350)
    expect(emit).toHaveBeenCalledTimes(2)
    u.frozen=true
    step(380,300)
    u.frozen=false
    step(410,300)
    scene.isAdventureReplica=true
    step(440,300)
    expect(emit).toHaveBeenCalledTimes(2)
})

it("resolve cada encontro uma vez e mede simultaneidade pelas entradas e saídas reais",()=>{
    const metric=vi.fn()
    const m=new BestiaryMetrics(metric)
    const group={}, other={}
    m.request(group);m.request(group);m.request(other)
    expect(metric.mock.calls.every(([k])=>k==="best_requests")).toBe(true)
    m.start(group);m.start(group);m.release();m.start(group)
    m.finish();m.finish()
    const values=(key:string)=>metric.mock.calls.filter(([k])=>k===key)
    expect(values("best_eligible")).toHaveLength(2)
    expect(values("best_signed")).toHaveLength(1)
    expect(values("best_peak").map(c=>c[1])).toEqual([1,2,2])
})
