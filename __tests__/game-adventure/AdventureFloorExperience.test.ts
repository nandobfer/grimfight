import { it, expect, vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { __esModule: true },
            {
                get: (o, k) => (k === "default" ? runtime : k in o ? Reflect.get(o, k) : Reflect.get(runtime, k)),
                has: () => true,
            },
        ),
)
import "../support/creatureWorld"
import "../../src/game/creature/CharacterRegistry"
import { AdventureEconomy } from "../../src/game/systems/Adventure/Economy/AdventureEconomy"
import { AdventureLoot } from "../../src/game/systems/Adventure/Economy/AdventureLoot"
import { AdventurePersistence, AdventureRoster } from "../../src/game/systems/Adventure/Expedition/AdventurePersistence"
import { AdventureFloorSnapshot } from "../../src/game/systems/Adventure/Expedition/AdventureFloorSnapshot"
import { AdventureExperience } from "../../src/game/systems/Adventure/Expedition/AdventureExperience"
import { generate, world } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import { economyLayout } from "../../src/game/systems/Adventure/Dungeon/DungeonEconomyLayout"
import { DungeonGeometry } from "../../src/game/systems/Adventure/Dungeon/DungeonGeometry"
import { DungeonVisibility } from "../../src/game/systems/Adventure/Dungeon/DungeonVisibility"

const config = { theme: "dark-dungeon", size: "small", seed: 4, floor: 1 } as const
const catalog = { components: () => ["bow"], completed: () => ["armor"], combinationResultFor: () => null }

it("o autosave do andar grava o progresso vivo de XP, com o crédito pendente já aplicado", () => {
    const map = generate(config),
        layout = economyLayout(map, config),
        geo = new DungeonGeometry(map),
        sight = new DungeonVisibility(geo)
    const economy = new AdventureEconomy(new AdventureLoot(config, catalog), new Map(layout.chests.map((c) => [c.id, c.source])), [
        "maximus",
    ])
    let raw: string | null = null
    const store = {
        getItem: () => raw,
        setItem: (_: string, value: string) => void (raw = value),
        removeItem: () => void (raw = null),
    }
    vi.stubGlobal("localStorage", store)
    const db = new AdventurePersistence(catalog, store),
        roster = new AdventureRoster()
    roster.seat("maximus")
    db.write(undefined, roster.snapshot(config, []))
    roster.saved = db.read()
    const progress = new AdventureExperience({ level: 1, xp: 0, total: 0 })
    progress.prepare(1, [{ id: "0:0", strong: false }])
    const pending = vi.fn(() => void progress.claim("0:0"))
    const king = {
        name: "skeleton_king",
        ...world(map.room("entrada")),
        active: false,
        health: 0,
        mana: 0,
        energy: 0,
        rage: 0,
        shield: 0,
        facing: "down",
        baseAttackDamage: 1,
        baseAbilityPower: 1,
        baseMaxHealth: 1,
        revivalProtectionUntil: 0,
        items: new Set(),
        statusEffects: [],
        manaLocked: false,
        canBeTargeted: true,
        animator: { attackSnapshot: () => undefined },
        scene: { combatClock: { nowMs: 0 }, projectiles: { getChildren: () => [] } },
    }
    const party = {
        humans: [],
        people: [],
        npc: new Map(),
        experience: progress,
        flushExperience: pending,
        snapshot: () => ({ members: [] }),
        selection: () => ({ revision: 1, serial: 0, roll: 0 }),
    }
    const flow = {
        phase: "explore",
        ruler: king,
        snapshot: () => ({ phase: "explore", channels: [], revision: 0, boss: { index: 0, enraged: false, cooldown: 100 } }),
    }
    const authority = { players: new Map(), snapshot: () => economy.snapshot(), loot: { catalog } }
    const floor = new AdventureFloorSnapshot(
        config,
        { formation: party, roster, authority, layout, gear: { consumed: [] } } as never,
        sight,
        [],
        flow as never,
        [],
    )
    floor.save()
    const reloaded = new AdventurePersistence(catalog, store).read()!
    expect(pending).toHaveBeenCalledOnce()
    expect(reloaded.experience).toEqual(progress.snapshot())
    expect(reloaded.experience!.total).toBeGreaterThan(0)
    expect(reloaded.floor).toBeDefined()
})
