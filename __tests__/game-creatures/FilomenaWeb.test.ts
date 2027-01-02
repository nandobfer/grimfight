import {it,expect,vi} from "vitest"
import {nest} from "../support/filomena"
import {FilomenaWeb} from "../../src/game/creature/classes/filomena/FilomenaWeb"
import {PoisonerTrait} from "../../src/game/systems/Traits/PoisonerTrait"
import {Dot} from "../../src/game/objects/StatusEffect/Dot"
import {DamageLinks} from "../../src/game/creature/components/DamageLinks"
it("a última vítima continua conectada sem receber a própria transmissão",()=>{
    const {u,enemy,scene,add}=nest(),other=add()
    u.setPoints(100)
    u.castAbility()
    other.takeDamage(other.health+1,u,"true")
    expect(u.web?.members.size).toBe(1)
    const hit=vi.spyOn(enemy,"takeDamage"),pulse=vi.fn()
    scene.events.on("silk-pulse",pulse)
    enemy.takeDamage(100,u,"true")
    expect(hit).toHaveBeenCalledOnce()
    expect(pulse).not.toHaveBeenCalled()
    scene.events.off("silk-pulse",pulse)
    enemy.takeDamage(enemy.health+1,u,"true")
    scene.events.emit("postupdate")
    expect(u.web).toBeUndefined()
})
it("compartilha o choque do veneno direto, sem retorno dos choques transmitidos",()=>{
    const {u,enemy,add}=nest(),b=add()
    u.setPoints(100)
    u.castAbility()
    const trait=new PoisonerTrait(["filomena"])
    trait.activeStage=8
    trait.applyModifier(u)
    enemy.armor=b.armor=0
    const source=vi.spyOn(enemy,"takeDamage"),other=vi.spyOn(b,"takeDamage")
    enemy.takeDamage(100,u,"poison")
    expect(source.mock.calls.map(([n,,type])=>[n,type])).toEqual([[100,"poison"],[80,"true"]])
    expect(other.mock.calls.map(([n,,type])=>[n,type])).toEqual([[25,"poison"],[20,"true"],[20,"poison"],[16,"true"]])
    trait.cleanup(u)
})
it("escudo, golpes simultâneos de aliado e reação tardia do item",()=>{
    const {u,enemy,add}=nest(),b=add(),c=add(80)
    u.setPoints(50)
    u.castAbility()
    const ally=Object.create(u)
    enemy.shield=1000
    const hits=vi.spyOn(c,"takeDamage")
    const health=enemy.health
    enemy.takeDamage(40,ally,"true")
    enemy.takeDamage(40,ally,"true")
    expect(enemy.health).toBe(health)
    expect(hits.mock.calls.map(hit=>hit[0])).toEqual([10,10])
    const burn=DamageLinks.reaction(()=>new Dot({user:u,target:b,duration:2000,tickRate:1000,tickDamage:30,damageType:"fire",abilityName:"Burn"}))
    burn.start()
    burn.update(1000)
    expect(hits).toHaveBeenCalledTimes(2)
    expect(DamageLinks.derived).toBe(false)
})
it("oito integrantes, um único percurso por par e nenhum após a expiração",()=>{
    const {u,enemy,add,scene}=nest()
    const others=Array.from({length:7},(_,i)=>add(64+i*30))
    u.setPoints(100)
    u.castAbility()
    const hits=others.map(t=>vi.spyOn(t,"takeDamage"))
    enemy.takeDamage(100,u,"true")
    expect(hits.flatMap(h=>h.mock.calls).reduce((n,c)=>n+c[0],0)).toBe(175)
    scene.combatClock.advance(u.web!.remaining)
    enemy.takeDamage(100,u,"true")
    for(const h of hits)expect(h).toHaveBeenCalledOnce()
    scene.events.emit("gamestate","idle")
    expect(u.web).toBeUndefined()
    for(const t of others)expect(t.statusEffects.size).toBe(0)
})
it.each([2,4,6,8])("impacto letal, redes coincidentes e choque sem recursão %i",stage=>{
    const {u,enemy,add,scene}=nest(),b=add(),c=add(90)
    u.setPoints(50)
    u.castAbility()
    const other=new FilomenaWeb(u,[enemy,b,c],3000,false)
    const trait=new PoisonerTrait(["filomena"])
    trait.activeStage=stage
    trait.applyModifier(u)
    const received=vi.spyOn(b,"takeDamage")
    enemy.health=1
    enemy.takeDamage(100,u,"true")
    expect(received).toHaveBeenCalledTimes(2)
    expect(received.mock.calls[0].slice(0,3)).toEqual([25,u,"poison"])
    expect(received.mock.calls[1][2]).toBe("true")
    expect(u.web?.members.size).toBe(2)
    other.destroy()
    scene.events.emit("gamestate","idle")
    c.takeDamage(100,u,"true")
    expect(received).toHaveBeenCalledTimes(2)
})
