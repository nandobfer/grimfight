import {expect,it} from "vitest"
import {battle} from "../support/godric"
import {CharacterRegistry} from "../../src/game/creature/CharacterRegistry"
it("loads the tower's level and identity without a round enchantment",()=>{
    const {u,cast,scene,enemy}=battle()
    u.levelUpTo(2)
    u.refreshStats()
    u.target=enemy
    cast()
    const loaded=CharacterRegistry.load(structuredClone(u.getDto()),scene)
    expect(loaded.name).toBe("godric")
    expect(loaded.id).toBe(u.id)
    expect(loaded.level).toBe(u.level)
    expect(loaded.statusEffects.size).toBe(0)
})
