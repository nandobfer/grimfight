import { expect, it } from "vitest"
import { setup } from "../support/lunaArena"
import { AdventureEquipment, projectStats } from "../../src/game/systems/Adventure/Economy/AdventureEquipment"
import { AdventureLoot } from "../../src/game/systems/Adventure/Economy/AdventureLoot"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { characterDetails, abilityRing } from "../../src/game/systems/Adventure/AdventureCharacterPresentation"
import { initialStance } from "../../src/game/systems/Adventure/Heroes/AdventureA10"
import { AdventureParty } from "../../src/game/systems/Adventure/Party/AdventureParty"
import { AdventureController } from "../../src/game/systems/Adventure/AdventureController"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"

it("keeps Eclipse through the strike while moving and aiming after a basic attack", () => {
    const { u, t, lastPlay, playAnimation } = setup("front")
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
    playAnimation(u)
    const before = t.health
    controller.decide()
    u.regenMana(16)
    const key = lastPlay(u)!
    expect(key).toContain("luna_warrior-casting-")
    expect(u.mana).toBe(0)
    expect(t.health).toBeLessThan(before)
    expect(u.shield).toBeGreaterThan(0)

    // The arena records play requests; supply Phaser's playback state between frame events.
    const clip = u.scene.anims.get(key)
    expect(clip.frames.length).toBeGreaterThan(1)
    const playback = { currentAnim: clip, isPlaying: true, currentFrame: { index: 1 } }
    Object.assign(u, { anims: playback })
    for (let index = 1; index <= clip.frames.length; index++) {
        playback.currentFrame.index = index
        u.emit("animationupdate", clip, playback.currentFrame)
        controller.decide()
        expect(u.body!.velocity.y).toBeGreaterThan(0)
        expect(lastPlay(u)).toBe(key)
    }
    playback.isPlaying = false
    u.emit("animationcomplete", clip)
    t.active = false
    controller.decide()
    expect(lastPlay(u)).toContain("-walking-")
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
