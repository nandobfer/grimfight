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
import { createCreatureScene } from "../support/creatureWorld"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { specialists, initialStance, stanceNames } from "../../src/game/systems/Adventure/Heroes/AdventureA10"
import { pilots } from "../../src/game/systems/Adventure/AdventureTypes"
import { companions, candidates } from "../../src/game/systems/Adventure/Party/AdventureRecruitment"
import { memberships } from "../../src/game/systems/Adventure/Party/AdventureTraits"
import { artifacts } from "../../src/game/systems/Adventure/Economy/AdventureArtifacts"
import { supportedItems, restore } from "../../src/game/systems/Adventure/Economy/AdventureInventory"
import { projectStats, AdventureEquipment } from "../../src/game/systems/Adventure/Economy/AdventureEquipment"
import { AdventureLoot } from "../../src/game/systems/Adventure/Economy/AdventureLoot"
import { AdventureController } from "../../src/game/systems/Adventure/AdventureController"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"

const roster = "zairon luna helyna chichi melo jacrost melisandre dranho silvia saulo antonio rodolfo sorita neryssa silvano".split(" ")
it.each(roster)("%s tem classe, perfil, lobby, traits e recrutamento", (name) => {
    expect(specialists).toContain(name)
    for (const list of [pilots, companions]) expect(list.filter((k) => k === name)).toHaveLength(1)
    expect(CharacterRegistry.definition(name).profile.abilityName).toBeTruthy()
    expect(pilots.some((p) => candidates([p], memberships).some((c) => c.name === name))).toBe(true)
})
it("posturas iniciais configuram curandeira e protetora", () => {
    expect(stanceNames("helyna")[initialStance("helyna")!]).toBe("Humana")
    expect(stanceNames("chichi")[initialStance("chichi")!]).toBe("Proteção")
})
it("mantém Sinergizer exclusivo da Torre", () => {
    expect(artifacts(ItemRegistry)).toHaveLength(16)
    expect(artifacts({ ...ItemRegistry, components: () => [], completed: () => [], combinationResultFor: () => null,
        artifacts: () => ["sinergizer", "unknown", "dawncore"] })).toEqual(["dawncore"])
    expect(supportedItems(ItemRegistry)).not.toContain("sinergizer")
    expect(() =>
        restore(
            { version: 1, players: [{ playerId: "p", inventory: [{ id: "i1", key: "sinergizer" }], equipped: [], gold: 0 }] },
            ItemRegistry,
        ),
    ).toThrow()
})
it.each(artifacts(ItemRegistry))("%s: projeção sem inscrição, equipamento, recálculo e remoção", (key) => {
    const { scene } = createCreatureScene({ state: "fighting", events: new Phaser.Events.EventEmitter(), combatClock: { nowMs: 0 } })
    const hero = CharacterRegistry.create("melo", scene, "hero")
    Object.assign(scene, {
        playerTeam: { activeTraits: [], getChildren: () => [hero], contains: () => true },
        enemyTeam: { getChildren: () => [] },
    })
    hero.refreshStats()
    hero.control = new AdventureController(hero, new AdventureEncounter("a", "b"), [])
    hero.team = scene.playerTeam
    const gear = new AdventureEquipment(new AdventureLoot({ theme: "dark-dungeon", size: "small", floor: 1, seed: 5 }, ItemRegistry))
    const copy = { id: "i1", key }
    const count = () => ["preupdate", "update", "gamestate"].map((k) => scene.events.listenerCount(k))
    const before = count()
    const projected = projectStats(hero, [copy], {})
    expect(Object.values(projected).every(Number.isFinite)).toBe(true)
    expect(count()).toEqual(before)
    gear.sync(hero, [copy])
    const equipped = [hero.maxHealth, hero.attackDamage, hero.abilityPower, hero.attackSpeed, hero.armor, hero.calculateAttackRange()]
    expect(equipped.every(Number.isFinite)).toBe(true)
    gear.rebuild(hero)
    expect([hero.maxHealth, hero.attackDamage, hero.abilityPower, hero.attackSpeed, hero.armor, hero.calculateAttackRange()]).toEqual(
        equipped,
    )
    gear.sync(hero, [])
    expect(count()).toEqual(before)
})
