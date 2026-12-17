import { describe, expect, it, vi } from "vitest"

// GRI-60: reverting Frank for good is removing his `RIG_ATLAS_MIGRATIONS` entry and nothing else. The
// character registry is loaded exactly as the game loads it, with that entry removed: Frank goes back
// to his default LPC sheet and portrait, and every other migrated creature keeps its atlas.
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

/**
 * Only the input data changes: Frank's entry is removed from the real `RIG_ATLAS_MIGRATIONS` before
 * anything reads it, and every selector (`rigAtlasMigration`, `creatureVisualChoice`,
 * `characterPortraitPath`, `rigAtlasVisualOrDefault`) runs as the game runs it.
 */
vi.mock("../../src/game/creature/visual/CreatureVisualMigration", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../../src/game/creature/visual/CreatureVisualMigration")>()
    const list = actual.RIG_ATLAS_MIGRATIONS as RigAtlasMigration[]
    const index = list.findIndex((migration) => migration.name === "frank")
    if (index < 0) throw new Error("Frank is not in RIG_ATLAS_MIGRATIONS")
    list.splice(index, 1)
    return actual
})

import { Game } from "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { FRANK_ATTACK_ROW } from "../../src/game/creature/classes/FrankAttack"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { characterPortraitPath, RIG_ATLAS_MIGRATIONS, type RigAtlasMigration } from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { SpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { createCreatureScene } from "../support/creatureWorld"
import { textureVisuals } from "../support/textureVisuals"

void Game

describe("removing Frank from the migration list (GRI-60)", () => {
    it("the registry still loads, with Frank on his LPC sheet, his thrust row and his old portrait", () => {
        expect(RIG_ATLAS_MIGRATIONS.map((migration) => migration.name)).not.toContain("frank")
        const visual = CreatureVisualRegistry.get("frank")
        expect(visual).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
        expect(visual).not.toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(visual?.textureKey).toBe("frank")
        // The real selector, with an empty legacy choice: only the missing entry sends Frank back.
        expect(characterPortraitPath("frank", new Set())).toBe("portraits/frank.webp")
        expect(characterPortraitPath("dranho", new Set())).toBe("portraits/dranho-rig.webp")

        const { scene, anims } = createCreatureScene()
        const frank = CharacterRegistry.create("frank", scene, "frank-reverted")
        for (const action of ["attacking1", "attacking2"] as const) {
            expect(anims.get(creatureAnimationKey("frank", action, "down")).frames).toHaveLength(FRANK_ATTACK_ROW.usedFramesPerRow)
            expect(frank.getAttackAnimationImpactFrame(action)).toBe(FRANK_ATTACK_ROW.impactFrame)
        }
    })

    it("every other migrated character keeps its atlas", () => {
        for (const migration of RIG_ATLAS_MIGRATIONS.filter((entry) => entry.kind === "character")) {
            for (const visual of textureVisuals(CreatureVisualRegistry.get(migration.name))) expect(visual, migration.name).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        }
    })
})
