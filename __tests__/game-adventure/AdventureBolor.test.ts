import { expect, it } from "vitest"
import { setup } from "../support/bolor"
await import("../../src/game/scenes/Game")
const { AdventureController } = await import("../../src/game/systems/Adventure/AdventureController")
const { AdventureEncounter } = await import("../../src/game/systems/Adventure/AdventureEncounter")
const { AdventureCompanion } = await import("../../src/game/systems/Adventure/Party/AdventureCompanion")
const { DungeonLayout } = await import("../../src/game/systems/Adventure/Dungeon/DungeonGenerator")
const { DungeonGeometry } = await import("../../src/game/systems/Adventure/Dungeon/DungeonGeometry")
const { DungeonNavigation } = await import("../../src/game/systems/Adventure/Dungeon/DungeonNavigation")
const { projectStats } = await import("../../src/game/systems/Adventure/Economy/AdventureEquipment")
const { adventureSheet } = await import("../../src/game/systems/Adventure/AdventureCharacterPresentation")
const { CharacterRegistry } = await import("../../src/game/creature/CharacterRegistry")
const { heroFactor } = await import("../../src/game/systems/Adventure/Expedition/AdventureBalance")

it.each(["manual", "automático", "companheiro"])("Bolor acerta o guarda isolado: %s", (mode) => {
    const { a, z, s, b, scene, overlaps, spores, playAnimation } = setup()
    a.setPosition(100, 100)
    b.setPosition(80, 80)
    s.setPosition(900, 900)
    z.setPosition(130, 100)
    scene.enemyTeam.remove(z)
    scene.enemyTeam.minions.add(z)
    a.target = undefined
    const e = new AdventureEncounter("a", "p")
    if (mode === "companheiro") {
        const map = new DungeonLayout(12, 12, 1)
        map.carve(1, 1, 10, 10)
        const ai = new AdventureCompanion(a, e, new DungeonNavigation(new DungeonGeometry(map)), 0)
        Object.assign(scene, { combatProximity: { queryCircle: () => [a, z], queryAvoidanceNeighbors: () => [] } })
        a.control = ai
        ai.leader = b
        ai.decide()
    } else {
        const ctrl = new AdventureController(a, e, [])
        a.control = ctrl
        e.submit({ encounterId: "a", playerId: "p", sequence: 1, aimX: mode === "manual" ? 1 : 0, aimY: 0, moveX: 0, moveY: 0 })
        ctrl.prepare({ x: 0, y: 0, width: 600, height: 600 }, "bolor")
        a.update(1, 0)
    }
    expect(a.target).toBe(z)
    const hp = z.health
    playAnimation(a)
    expect(z.health).toBeLessThan(hp)
    expect(spores()).toEqual([{ target: "z", count: 1 }])
    expect(overlaps).toHaveLength(0)
})
it("a projeção usa o nível do herói e o AP dos equipamentos, em qualquer ordem", () => {
    const { a } = setup()
    const def = CharacterRegistry.definition("bolor")
    a.setAdventureLevel(3, heroFactor(3))
    a.refreshStats()
    expect(a.attackDamage).toBeCloseTo(adventureSheet(def, 3).attackDamage)
    const items = [
        { key: "rabadon", id: "hat" },
        { key: "archangelstaff", id: "staff" },
    ]
    const preview = projectStats(a, items, {})
    expect(preview.abilityPower).toBe(0)
    expect(preview.attackDamage).toBeGreaterThan(a.attackDamage)
    expect(projectStats(a, items.reverse(), {})).toEqual(preview)
})
