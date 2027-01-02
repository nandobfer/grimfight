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
import { melee } from "../../src/game/systems/Adventure/Heroes/AdventureA08"
import { pilots, pioneers } from "../../src/game/systems/Adventure/AdventureTypes"
import { companions, candidates } from "../../src/game/systems/Adventure/Party/AdventureRecruitment"
import { memberships } from "../../src/game/systems/Adventure/Party/AdventureTraits"
import { AdventureLobby } from "../../src/game/systems/Adventure/Multiplayer/AdventureLobby"
import { characterPortraitPath } from "../../src/game/creature/visual/CreatureRigCatalog"
import { passiveAbility } from "../../src/game/systems/Adventure/AdventureCharacterPresentation"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"

it("acrescenta o lote sem substituir os pilotos ou duplicar NPCs", () => {
    expect(melee).toHaveLength(20)
    expect(melee).toContain("kirido")
    expect(melee).toContain("abel")
    expect(melee).toContain("uriel")
    expect(melee).toContain("godric")
    expect(melee).toContain("bolor")
    expect(pilots.slice(0, pioneers.length)).toEqual(pioneers)
    expect(companions.slice(0, 4)).toEqual(["arthas", "vania", "yue", "grok"])
    expect(new Set(companions).size).toBe(companions.length)
    expect(new Set(pilots).size).toBe(pilots.length)
})
it.each(melee)("%s pode ser escolhido, reservado e recrutado com trait em comum", (name) => {
    const l = new AdventureLobby()
    l.add("guest")
    l.choose("guest", name)
    expect(l.find("guest")?.hero).toBe(name)
    expect(l.choose("host", name)).toBeTruthy()
    expect(companions).toContain(name)
    expect(candidates([name], memberships).some((c) => c.name === name)).toBe(false)
    expect(pilots.some((p) => candidates([p], memberships).some((c) => c.name === name))).toBe(true)
    const { profile } = CharacterRegistry.definition(name)
    expect(profile.abilityName).toBeTruthy()
    expect(characterPortraitPath(name)).toBeTruthy()
    expect(passiveAbility({ ...profile, name })).toBe(["frank", "grok", "ragnaros", "iago"].includes(name))
})
