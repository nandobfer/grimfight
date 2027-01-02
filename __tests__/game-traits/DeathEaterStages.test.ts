import { expect,it } from "vitest"
import { arena } from "../support/abel"
import { DeathEaterTrait } from "../../src/game/systems/Traits/DeathEaterTrait"
import { Sinergizer } from "../../src/game/systems/Items/artifact/Sinergizer"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"

it("conta nomes distintos até o máximo e regride ao remover a contribuição", () => {
    const {scene} = arena()
    const names = ["zairon","arthas","frank","dracula","lucio","abel","bolor","serginho","melo"]
    const trait = new DeathEaterTrait(names.slice(0,8))
    const units = names.map((name,i) => {
        const u = CharacterRegistry.create(name,scene,`${i}`)
        if (i >= 8) u.items.add(new Sinergizer(scene,undefined,false,"Deatheater"))
        return u
    })
    expect([...trait.stages.values()].map(v=>[v.hpMultiplier,v.statsMultiplier])).toEqual([[.3,.75],[.45,1.25],[.6,1.75],[.75,2.25]])
    for (let n=9;n>=0;n--) {
        trait.startApplying(units.slice(0,n).flatMap(u=>[u,u]))
        expect(trait.activeStage).toBe(Math.min(8,n-n%2))
    }
})
