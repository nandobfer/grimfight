import {expect,it,vi} from "vitest"
import {nest} from "../support/filomena"
import type {Creature} from "../../src/game/creature/Creature"
import {FilomenaPoison} from "../../src/game/objects/StatusEffect/FilomenaPoison"
import {FilomenaProjectile} from "../../src/game/objects/Projectile/FilomenaProjectile"
import {GelatinOrb} from "../../src/game/objects/Projectile/GelatinOrb"
import {CharacterRegistry} from "../../src/game/creature/CharacterRegistry"
const {pendingCombat,resumeCombat,flights,launch}=await import("../../src/game/systems/Adventure/Expedition/AdventurePendingCombat")

it("retoma rede, raiz e veneno parcial sem novo impacto",()=>{
    const a=nest(),b=nest()
    const ids=new Map<Creature,string>([[a.u,"f"],[a.enemy,"a"],[a.add(),"b"]])
    const units=new Map<string,Creature>([["f",b.u],["a",b.enemy],["b",b.add()]])
    a.u.setPoints(78)
    a.u.castAbility()
    a.scene.combatClock.advance(700)
    for(const e of a.enemy.statusEffects)e.update(700)
    const owner=structuredClone(pendingCombat(a.u,ids,700)),victim=structuredClone(pendingCombat(a.enemy,ids,700))
    const hit=vi.spyOn(b.enemy,"takeDamage")
    b.u.setPoints(owner.silk!.points)
    resumeCombat(b.u,owner,units)
    resumeCombat(b.enemy,victim,units)
    expect(b.u.web?.remaining).toBe(a.u.web?.remaining)
    expect(b.u.web?.members.size).toBe(2)
    expect(b.enemy.rooted).toBe(true)
    const dot=[...b.enemy.statusEffects].find(e=>e instanceof FilomenaPoison)!
    dot.update(299)
    expect(hit).not.toHaveBeenCalled()
    dot.update(1)
    expect(hit).toHaveBeenCalledOnce()
})
it("restaura a Catedral de uma vítima no piso original mesmo após caminhar",()=>{
    const a=nest(),b=nest()
    const ids=new Map<Creature,string>([[a.u,"f"],[a.enemy,"a"]])
    const units=new Map<string,Creature>([["f",b.u],["a",b.enemy]])
    Object.assign(a.enemy,{control:{encounterGroup:"boss"}})
    Object.assign(b.enemy,{control:{encounterGroup:"boss"}})
    a.u.setPoints(100)
    a.u.castAbility()
    const origin={x:a.u.x,y:a.u.y}
    b.u.x=a.u.x+=180
    a.scene.combatClock.advance(1200)
    const saved=structuredClone(pendingCombat(a.u,ids,1200))
    const hit=vi.spyOn(b.enemy,"takeDamage")
    resumeCombat(b.u,saved,units)
    expect(b.u.web?.origin).toEqual(origin)
    expect(b.u.web?.remaining).toBe(a.u.web?.remaining)
    expect(b.u.web?.members.has(b.enemy)).toBe(true)
    delete saved.silk!.web!.origin
    resumeCombat(b.u,saved,units)
    expect(b.u.web?.origin.x).toBe(b.u.x)
    expect(hit).not.toHaveBeenCalled()
})
it("restaura o dardo e o orbe no mesmo checkpoint sem rolar novamente",()=>{
    const {u,scene,enemy,addPlayer}=nest()
    const remulo=addPlayer(CharacterRegistry.create("remulo",scene,"r"))
    const ids=new Map<Creature,string>([[u,"f"],[enemy,"a"],[remulo,"r"]])
    const dart=new FilomenaProjectile(u,enemy,90)
    dart.fire(enemy)
    const orb=new GelatinOrb(remulo,enemy)
    orb.fire(enemy)
    Object.assign(scene,{projectiles:{add:vi.fn(),getChildren:()=>[dart,orb]}})
    const saved=flights(ids,scene)
    expect(saved).toMatchObject([{kind:"silk",damage:90,intended:"a"},{kind:"gel",owner:"r",intended:"a"}])
    const roll=vi.spyOn(u,"rollDestiny"),resume=vi.spyOn(FilomenaProjectile.prototype,"resumeFlight")
    const resumeOrb=vi.spyOn(GelatinOrb.prototype,"resumeFlight")
    launch(saved,new Map([...ids].map(([unit,id])=>[id,unit])))
    expect(resume).toHaveBeenCalledOnce()
    expect(resumeOrb).toHaveBeenCalledOnce()
    expect(roll).not.toHaveBeenCalled()
})
