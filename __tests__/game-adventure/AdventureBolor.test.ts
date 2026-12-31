import { expect, it, vi } from "vitest"
import { setup } from "../support/bolor"
import { installAnimationClock } from "../support/phaserAnimationClock"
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

it.each(["Torre", "Aventura"])("%s: a colheita resolve no contato e chega à pose de impacto", mode => {
    const { a, z, scene } = setup()
    a.setPosition(100, 100)
    z.setPosition(130, 100)
    const manager = scene.anims as unknown as import("../support/fakeAnimationManager").FakeAnimationManager
    const clock = installAnimationClock(a, [...manager.animations.values()].map(anim => ({ key: anim.key, frames: anim.frames.length })))
    if (mode === "Aventura") {
        const e = new AdventureEncounter("a", "p")
        const ctrl = new AdventureController(a, e, [])
        a.control = ctrl
        e.submit({ encounterId: "a", playerId: "p", sequence: 1, aimX: 1, aimY: 0, moveX: 0, moveY: 0 })
        ctrl.prepare({ x: 0, y: 0, width: 600, height: 600 }, "bolor")
    }
    a.health /= 2
    const hp = a.health
    a.gainMana(a.maxMana)
    const hits = vi.spyOn(z, "takeDamage")
    const step = () => { clock.step(16); a.update(clock.now, 16) }
    while (clock.now < 3000 && a.health === hp) step()
    expect(a.health).toBeGreaterThan(hp)
    expect(hits.mock.calls.map(c => c[2])).toEqual(["normal", "poison"])
    expect(clock.state.currentAnim?.key).toContain("-casting-")
    expect(clock.state.currentFrame?.index).toBe(1)
    while (clock.now < 4000 && clock.state.currentFrame!.index < 3) {
        step()
        expect(clock.state.currentAnim?.key).toContain("-casting-")
    }
    expect(clock.state.currentFrame!.index).toBe(3)
    // A lost target normally triggers idle while the Tower reacquires one.
    a.target = undefined
    step()
    expect(clock.state.currentAnim?.key).toContain("-casting-")
    while (clock.now < 5000 && hits.mock.calls.length === 2) step()
    expect(hits.mock.calls[2]?.[2]).toBe("normal")
})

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
