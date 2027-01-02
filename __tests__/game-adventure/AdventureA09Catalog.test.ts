import { expect, it, vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { __esModule: true },
            { get: (o, k) => (k === "default" ? runtime : k in o ? Reflect.get(o, k) : Reflect.get(runtime, k)), has: () => true },
        ),
)
import { ranged } from "../../src/game/systems/Adventure/Heroes/AdventureA09"
import { pilots, training } from "../../src/game/systems/Adventure/AdventureTypes"
import { companions, candidates } from "../../src/game/systems/Adventure/Party/AdventureRecruitment"
import { memberships } from "../../src/game/systems/Adventure/Party/AdventureTraits"
import { AdventureLobby } from "../../src/game/systems/Adventure/Multiplayer/AdventureLobby"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { passiveAbility } from "../../src/game/systems/Adventure/AdventureCharacterPresentation"
it("covers all fourteen kits", () => expect(ranged).toHaveLength(14))
it.each(ranged)("%s: seleção, reserva, sinergia, mira e recurso", (name) => {
    const lobby = new AdventureLobby()
    lobby.add("guest")
    lobby.choose("guest", name)
    expect(lobby.find("guest")?.hero).toBe(name)
    expect(lobby.choose("host", name)).toBeTruthy()
    expect(pilots.filter((n) => n === name)).toHaveLength(1)
    expect(companions.filter((n) => n === name)).toHaveLength(1)
    expect(pilots.some((p) => candidates([p], memberships).some((c) => c.name === name))).toBe(true)
    expect(candidates([name], memberships).some((c) => c.name === name)).toBe(false)
    const { profile } = CharacterRegistry.definition(name)
    expect(training.halfAngle[name]).toBe(training.halfAngle[profile.baseAttackRange === 1 ? "maximus" : "laherce"])
    expect(passiveAbility({ ...profile, name })).toBe(["statikk", "vania", "reno", "freud", "rokmora"].includes(name))
})
