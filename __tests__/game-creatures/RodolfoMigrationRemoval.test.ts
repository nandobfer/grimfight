import { expect, it, vi } from "vitest"

const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const stub = createPhaserRuntimeStub()
    Object.assign(globalThis, { Phaser: stub })
    return stub
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { __esModule: true },
            {
                get: (obj, key) => (key === "default" ? runtime : key in obj ? Reflect.get(obj, key) : runtime[key]),
                has: () => true,
            }
        )
)

// Vitest isolates the module for this file. Filter its lookup, including the internal lookup
// made by characterPortraitPath, before the registries boot. No splicing the production list.
vi.mock("../../src/game/creature/visual/CreatureVisualMigration", async (importOriginal) => {
    const original = await importOriginal<typeof import("../../src/game/creature/visual/CreatureVisualMigration")>()
    const fixture = original.RIG_ATLAS_MIGRATIONS.filter((entry) => entry.name !== "rodolfo")
    vi.spyOn(original.RIG_ATLAS_MIGRATIONS, "find").mockImplementation(fixture.find.bind(fixture))
    return { ...original, RIG_ATLAS_MIGRATIONS: fixture }
})

import "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { characterPortraitPath, rigAtlasMigration } from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { createCreatureScene } from "../support/creatureWorld"

it("boots with Rodolfo's SVG and portrait when his migration is absent, leaving other rigs active", () => {
    expect(rigAtlasMigration("rodolfo")).toBeUndefined()
    expect(characterPortraitPath("rodolfo", new Set())).toBe("portraits/rodolfo.webp")
    const spritesheet = vi.fn()
    CreatureVisualRegistry.preload(["rodolfo"], { load: { spritesheet } } as unknown as Phaser.Scene)
    expect(spritesheet).toHaveBeenCalledWith(
        "rodolfo",
        expect.stringMatching(/^spritesheets\/characters\/rodolfo\.svg(?:\?|$)/),
        expect.objectContaining({ frameWidth: 64 })
    )
    const { scene, anims } = createCreatureScene()
    CharacterRegistry.create("rodolfo", scene, "reverted")
    expect(anims.get("rodolfo-casting-down").frames).toHaveLength(7)
    expect(CreatureVisualRegistry.get("yue")).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
})
