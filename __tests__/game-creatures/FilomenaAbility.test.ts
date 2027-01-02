import {it,expect,vi} from "vitest"
import {nest} from "../support/filomena"
import {FilomenaPoison} from "../../src/game/objects/StatusEffect/FilomenaPoison"
import {SilkRoot} from "../../src/game/objects/StatusEffect/SilkRoot"
it("no duelo só a Catedral mantém o vínculo até o fim",()=>{
    const {u,enemy,scene}=nest()
    u.setPoints(50)
    u.castAbility()
    expect(u.web).toBeUndefined()
    u.setPoints(100)
    u.castAbility()
    expect(u.web?.members.has(enemy)).toBe(true)
    scene.combatClock.advance(u.web!.remaining)
    scene.events.emit("postupdate")
    expect(u.web).toBeUndefined()
})
it.each([20,50,100])("limites, pulsos e renovação na forma %i",points=>{
    const {u,enemy,add}=nest()
    const edge=add(160),far=add(161)
    add(50);add(65);add(80)
    u.setPoints(points)
    expect(u.castAbility()).toBe(true)
    expect(edge.rooted).toBe(points!==50)
    expect(far.rooted).toBe(points===100)
    expect(u.web?.members.size??0).toBe(points===50?4:points===100?6:0)
    u.castAbility()
    const effects=[...enemy.statusEffects]
    const dots=effects.filter(e=>e instanceof FilomenaPoison)
    expect(dots).toHaveLength(1)
    const d=dots[0],tick=vi.spyOn(d,"tick")
    d.update(999)
    expect(tick).not.toHaveBeenCalled()
    d.update(d.duration)
    expect(tick).toHaveBeenCalledTimes(points===100?5:3)
    expect(d.isActive).toBe(false)
    for(const root of effects)if(root instanceof SilkRoot)root.update(root.duration)
    expect(enemy.rooted).toBe(false)
})
