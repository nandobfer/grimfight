import { expect, it, vi } from "vitest"
import { setup } from "../support/lunaArena"
import { installAnimationClock } from "../support/phaserAnimationClock"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"
import { AdventureEquipment, projectStats } from "../../src/game/systems/Adventure/Economy/AdventureEquipment"
import { AdventureLoot } from "../../src/game/systems/Adventure/Economy/AdventureLoot"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { characterDetails, abilityRing } from "../../src/game/systems/Adventure/AdventureCharacterPresentation"
import { initialStance } from "../../src/game/systems/Adventure/Heroes/AdventureA10"
import { AdventureParty } from "../../src/game/systems/Adventure/Party/AdventureParty"
import { AdventureController } from "../../src/game/systems/Adventure/AdventureController"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"

it.each([
    ["front", false], ["front", true], ["back", false], ["back", true],
] as const)("finishes %s cast while moving and resumes walking and attacking (turn: %s)", (stance, turn) => {
    const { u, t, playAnimation } = setup(stance)
    const texture = stance === "front" ? "luna_warrior" : "luna"
    if (stance === "back") u.health = u.maxHealth / 2
    const heal = vi.spyOn(u, "heal")
    const shield = vi.spyOn(u, "gainShield")
    const encounter = new AdventureEncounter("run", "local")
    const controller = new AdventureController(u, encounter, [])
    u.control = controller
    encounter.submit({ encounterId: "run", playerId: "local", sequence: 1, moveX: 0, moveY: 1, aimX: 1, aimY: 0 })
    controller.prepare({ x: 0, y: 0, width: 400, height: 400 }, "luna")
    controller.decide()
    expect(u.target).toBe(t)
    expect(u.attacking).toBe(true)
    for (let i = 0; i < 200 && u.mana < u.maxMana; i++) u.regenMana(100)
    expect(u.mana).toBe(u.maxMana)
    expect(shield).not.toHaveBeenCalled()
    playAnimation(u)
    const before = t.health
    controller.decide()
    const manager = u.scene.anims as unknown as FakeAnimationManager
    const clock = installAnimationClock(u, [...manager.animations.values()]
        .filter(clip => clip.key.startsWith(texture + "-"))
        .map(({ key, frames, frameRate, repeat }) => ({ key, frames: frames.length, frameRate, repeat })))
    const { state } = clock
    u.regenMana(16)
    const clip = state.currentAnim!
    expect(clip.key).toBe(`${texture}-casting-right`)
    expect(u.mana).toBe(0)
    if (stance === "front") expect(t.health).toBeLessThan(before)
    else expect(heal).toHaveBeenCalledOnce()
    expect(u.shield).toBeGreaterThan(0)

    const tick = 1000 / clip.frameRate
    for (let index = 1; index <= clip.frames.length; index++) {
        if (turn && index === 2) {
            encounter.submit({ ...encounter.command!, sequence: 2, aimX: 0, aimY: 1 })
            controller.prepare({ x: 0, y: 0, width: 400, height: 400 }, "luna")
        }
        controller.decide()
        expect(u.body!.velocity.y).toBeGreaterThan(0)
        expect(state.currentAnim!.key).toBe(turn && index >= 2 ? `${texture}-casting-down` : clip.key)
        expect(state.currentFrame!.index).toBe(index)
        clock.step(tick + 0.01)
    }
    expect(state.isPlaying).toBe(false)
    expect(shield).toHaveBeenCalledOnce()
    if (stance === "back") expect(heal).toHaveBeenCalledOnce()
    expect(state.currentAnim!.repeat).toBe(-1)
    t.active = false
    controller.decide()
    expect(state.currentAnim!.key).toContain("-walking-")
    t.active = true
    encounter.submit({ ...encounter.command!, sequence: 3, aimX: 1, aimY: 0 })
    controller.prepare({ x: 0, y: 0, width: 400, height: 400 }, "luna")
    controller.decide()
    expect(state.currentAnim!.key).toContain("-attacking")
    expect(u.attacking).toBe(true)
})
it.each([true, false])("allows stance changes for the owner outside combat (companion: %s)", (npc) => {
    const { u, scene } = setup("back")
    const p = { unit: npc ? { id: "other", name: "melo" } : u, encounter: { playerId: "host" } }
    if (npc) u.id = "npc:1"
    const party = Object.assign(Object.create(AdventureParty.prototype), {
        game: scene,
        people: [p],
        economy: {},
        npc: new Map(npc ? [[1, { unit: u, owner: "host" }]] : []),
    })
    if (npc) expect(party.changeStance({ ...p, encounter: { playerId: "guest" } }, u.id)).toBe(false)
    for (const key of ["attacking", "frozen", "casting"] as const) {
        u[key] = true
        expect(party.changeStance(p, u.id)).toBe(false)
        u[key] = false
    }
    for (const stance of ["front", "middle", "back"]) {
        expect(party.changeStance(p, u.id)).toBe(true)
        expect(u.stance).toBe(stance)
    }
})
it("changes gear and stance without free health or passive mana", () => {
    const { u } = setup("back")
    expect(initialStance(u.name)).toBe("back")
    const gear = new AdventureEquipment(new AdventureLoot({ theme: "dark-dungeon", size: "small", floor: 1, seed: 5 }, ItemRegistry))
    u.health = u.maxHealth * 0.4
    u.gainMana(5)
    for (const stance of ["front", "middle", "back"] as const) {
        u.stance = stance
        gear.rebuild(u)
        expect(u.health / u.maxHealth).toBeCloseTo(0.4)
        const details = characterDetails(u)
        expect(details.passive).toBe(stance === "middle")
        if (stance === "middle") {
            expect(u.maxMana).toBe(0)
            expect(projectStats(u, [], {}).maxMana).toBe(0)
            expect(abilityRing(details, u.mana, u.maxMana).state).toBe("Passiva")
        }
    }
    expect(u.mana).toBe(0)
    expect(u.manaLocked).toBe(false)
})
