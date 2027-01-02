import {expect,it} from "vitest"
import {nest} from "../support/filomena"
import {CharacterRegistry} from "../../src/game/creature/CharacterRegistry"
import {TraitsRegistry} from "../../src/game/systems/Traits/TraitsRegistry"
it("oferta única, preparo e nova rodada sem bônus temporários",()=>{
    const {u,scene,add}=nest()
    expect(CharacterRegistry.getAllRegistered().filter(n=>n.startsWith("filomena"))).toEqual(["filomena"])
    expect(TraitsRegistry.compTraits(["filomena"]).map(t=>t.name).sort()).toEqual(["Destiny","Poisoner"])
    const dto=u.getDto()
    add()
    u.setPoints(120)
    u.castAbility()
    expect(u.getDto()).toEqual(dto)
    u.emit("died")
    expect(u.evolution.points).toBe(120)
    expect(u.web).toBeUndefined()
    scene.events.emit("gamestate","idle")
    expect(u.evolution.points).toBe(0)
    expect(u.maxHealth).toBe(u.baseMaxHealth)
})
