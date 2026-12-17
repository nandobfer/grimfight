import { describe, expect, it, vi } from "vitest"

// GRI-48: removing Maximus from RIG_ATLAS_MIGRATIONS reverts him for good. The game still loads its
// registries, Maximus plays the LPC sheet with the legacy portrait, and the other migrated creatures
// keep their atlases.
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

// The entry is removed from the real list itself, before any registry reads it: every function of the
// module (migration lookup, visual choice, portrait choice) stays the production one.
vi.mock("../../src/game/creature/visual/CreatureVisualMigration", async (importOriginal) => {
    const original = await importOriginal<typeof import("../../src/game/creature/visual/CreatureVisualMigration")>()
    const list = original.RIG_ATLAS_MIGRATIONS as RigAtlasMigration[]
    // Once the entry is really removed there is nothing to splice; a -1 would drop the last entry instead.
    const index = list.findIndex((migration) => migration.name === "maximus")
    if (index >= 0) list.splice(index, 1)
    return original
})

import { Game } from "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { SpritesheetCreatureVisualDefinition, SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { RIG_ATLAS_MIGRATIONS, characterPortraitPath, rigAtlasMigration, type RigAtlasMigration } from "../../src/game/creature/visual/CreatureVisualMigration"
import { textureVisuals } from "../support/textureVisuals"

void Game
void MonsterRegistry

describe("Maximus without an entry in RIG_ATLAS_MIGRATIONS", () => {
    it("loads the registries with Maximus back on his LPC sheet and the rest of the catalogue untouched", () => {
        expect(RIG_ATLAS_MIGRATIONS.some((migration) => migration.name === "maximus")).toBe(false)
        expect(rigAtlasMigration("maximus")).toBeUndefined()
        expect(RIG_ATLAS_MIGRATIONS.length).toBeGreaterThan(0)
        expect(CharacterRegistry.getAllRegistered()).toContain("maximus")

        const maximus = CreatureVisualRegistry.get("maximus")!
        expect(maximus).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
        expect(maximus).not.toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        const spritesheet = vi.fn()
        maximus.preload({ load: { spritesheet } } as unknown as Phaser.Scene)
        expect(spritesheet).toHaveBeenCalledWith("maximus", expect.stringMatching(/^spritesheets\/characters\/maximus\.png(?:\?|$)/), expect.anything())
        expect(characterPortraitPath("maximus")).toBe("portraits/maximus.webp")

        for (const name of RIG_ATLAS_MIGRATIONS.map((migration) => migration.name)) {
            for (const visual of textureVisuals(CreatureVisualRegistry.get(name))) expect(visual, name).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        }
    })
})
