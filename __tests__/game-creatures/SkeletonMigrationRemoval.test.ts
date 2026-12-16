import { describe, expect, it, vi } from "vitest"

// GRI-38: reverting the skeleton for good is removing its `RIG_ATLAS_MIGRATIONS` entry and nothing
// else. The monster registry is loaded here exactly as the game loads it, with that entry removed:
// it must still load, register the skeleton on its default LPC sheet and register every other monster.
const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return { runtime }
})

vi.mock("phaser", () => {
    const runtime = phaser.runtime
    return new Proxy(
        { __esModule: true },
        {
            get: (target, key) => (key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key]),
            has: () => true,
        }
    )
})

/** The migration list without the skeleton entry; every lookup goes through the trimmed list. */
vi.mock("../../src/game/creature/visual/CreatureVisualMigration", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../../src/game/creature/visual/CreatureVisualMigration")>()
    const list = actual.RIG_ATLAS_MIGRATIONS.filter((migration) => migration.name !== "skeleton")
    const rigAtlasMigration = (name: string) => list.find((migration) => migration.name === name)
    return {
        ...actual,
        RIG_ATLAS_MIGRATIONS: list,
        rigAtlasMigration,
        loadLegacyCreatureVisuals: () => new Set<string>(),
        creatureVisualChoice: (name: string, legacy: ReadonlySet<string> = new Set()) => {
            if (!rigAtlasMigration(name)) throw new Error(`"${name}" is not a creature migrated to a rig atlas`)
            return legacy.has(name) ? "legacy" : "atlas"
        },
    }
})

import { Game } from "../../src/game/scenes/Game"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { RIG_ATLAS_MIGRATIONS } from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { LPC_SPRITESHEET_ANIMATIONS } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { SpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { createCreatureScene } from "../support/creatureWorld"

void Game

describe("removing the skeleton from the migration list (GRI-38)", () => {
    it("the registry still loads, with the skeleton on its default LPC sheet", () => {
        expect(RIG_ATLAS_MIGRATIONS.map((migration) => migration.name)).not.toContain("skeleton")
        const visual = CreatureVisualRegistry.get("skeleton")
        expect(visual).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
        expect(visual).not.toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(visual?.textureKey).toBe("skeleton")

        const { scene, anims } = createCreatureScene()
        MonsterRegistry.create("skeleton", scene)
        for (const animation of LPC_SPRITESHEET_ANIMATIONS) expect(anims.exists(creatureAnimationKey("skeleton", animation.key, "down"))).toBe(true)
        expect(anims.exists(creatureAnimationKey("skeleton", "casting", "down"))).toBe(false)
    })

    it("every other monster stays registered, and the other migrated creatures keep their atlas", () => {
        const names = MonsterRegistry.names()
        for (const name of [...new Set(Skeleton.weightedList), "skeleton_necromancer", "slime", "zombie", "demonic"]) expect(names, name).toContain(name)
        for (const migration of RIG_ATLAS_MIGRATIONS.filter((entry) => entry.kind === "monster")) {
            expect(CreatureVisualRegistry.get(migration.name)).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        }
    })
})
