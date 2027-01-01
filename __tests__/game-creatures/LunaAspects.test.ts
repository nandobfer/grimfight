import { expect, it } from "vitest"
import { setup } from "../support/lunaArena"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { aspects, ECLIPSE_SHIELD_DURATION_MS } from "../../src/game/creature/classes/luna/LunaAspects"
import { Luna } from "../../src/game/creature/classes/Luna"
it("describes Holy damage and shield duration on the board and in offers", () => {
    const { u } = setup("front")
    for (const sheet of [u.abilitySheet(), CharacterRegistry.definition("luna").sheet(1)]) {
        const text = Luna.describeAbility(sheet).split("\n")[0]
        expect(text).toContain("250% AD)] de dano Holy")
        expect(text).toContain(`${ECLIPSE_SHIELD_DURATION_MS / 1000} segundos`)
    }
})
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { DruidTrait } from "../../src/game/systems/Traits/DruidTrait"
it("retains equipped items and Druid through the full cycle", () => {
    const { u, scene, playerTeam } = setup("front")
    const druid = new DruidTrait(["luna"])
    druid.startApplying([u])
    playerTeam.activeTraits.push(druid)
    const item = ItemRegistry.create("guinsoo", scene)
    u.equipItem(item, true)
    u.refreshStats()
    const start = u.abilitySheet()
    expect(start.maxHealth).toBeGreaterThan(u.baseMaxHealth)
    expect(start.attackSpeed).toBeGreaterThan(u.baseAttackSpeed)
    for (const stance of ["middle", "back", "front"] as const) {
        u.stance = stance
        u.refreshStats()
        expect([...u.items]).toEqual([item])
    }
    expect(u.abilitySheet()).toEqual(start)
})
it("keeps the offer and live stats equivalent before placement", () => {
    const { u } = setup("back")
    u.stance = undefined
    const def = CharacterRegistry.definition("luna")
    for (const level of [1, 2, 3]) {
        if (level > 1) u.levelUp()
        u.calculateStats()
        expect(u.abilitySheet()).toMatchObject(def.sheet(level))
    }
})
it("rebuilds each form without stacking health or armor", () => {
    const { u } = setup("front")
    for (const stance of ["front", "middle", "back", "front"] as const) {
        u.stance = stance
        u.refreshStats()
        const p = aspects[stance]
        expect([u.attackRange, u.maxHealth, u.attackSpeed, u.armor, u.maxMana]).toEqual([
            p.baseAttackRange,
            p.baseMaxHealth,
            p.baseAttackSpeed,
            p.baseArmor,
            p.baseMaxMana,
        ])
        if (stance === "middle") {
            u.gainMana(999)
            expect(u.mana).toBe(0)
            expect(u.canStartAbility()).toBe(false)
        }
    }
})
