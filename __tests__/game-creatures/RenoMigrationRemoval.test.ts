import { describe, expect, it, vi } from "vitest"

// GRI-61: reverting Reno for good is removing his `RIG_ATLAS_MIGRATIONS` entry and nothing else. The
// character registry is loaded exactly as the game loads it, with that entry removed: Reno is back on
// his default LPC sheet with the single punch of his class, and the rest of the catalog is untouched.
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

/** The migration list without the Reno entry; every lookup goes through the trimmed list. */
vi.mock("../../src/game/creature/visual/CreatureVisualMigration", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../../src/game/creature/visual/CreatureVisualMigration")>()
    const list = actual.RIG_ATLAS_MIGRATIONS.filter((migration) => migration.name !== "reno")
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
import type { Character } from "../../src/game/creature/character/Character"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { RIG_ATLAS_MIGRATIONS } from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { LEGACY_CLASS_ATTACK_ACTION } from "../../src/game/creature/visual/LegacyClassAttacks"
import { SpritesheetCreatureVisualDefinition, SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { createCreatureScene } from "../support/creatureWorld"
import { textureVisuals } from "../support/textureVisuals"

void Game

describe("removing Reno from the migration list (GRI-61)", () => {
    it("the registry still loads, with Reno on his default LPC sheet and his single punch", () => {
        expect(RIG_ATLAS_MIGRATIONS.map((migration) => migration.name)).not.toContain("reno")
        const visual = CreatureVisualRegistry.get("reno")
        expect(visual).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
        expect(visual).not.toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(visual).not.toBeInstanceOf(JsonAtlasCreatureVisualDefinition)

        const { scene, anims } = createCreatureScene()
        const reno = CharacterRegistry.create("reno", scene, "reno-reverted") as Character
        expect(reno.getAttackingAnimation()).toBe(LEGACY_CLASS_ATTACK_ACTION)
        expect(anims.exists(creatureAnimationKey("reno", LEGACY_CLASS_ATTACK_ACTION, "down"))).toBe(true)
        expect(anims.exists(creatureAnimationKey("reno", "attacking1", "down"))).toBe(false)
    })

    it("the other migrated characters keep their atlas", () => {
        for (const migration of RIG_ATLAS_MIGRATIONS.filter((entry) => entry.kind === "character")) {
            for (const visual of textureVisuals(CreatureVisualRegistry.get(migration.name))) expect(visual, migration.name).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        }
        expect(CharacterRegistry.getAllRegistered()).toContain("reno")
    })
})
