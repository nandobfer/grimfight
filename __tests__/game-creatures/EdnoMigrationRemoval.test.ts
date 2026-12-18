import { expect, it, vi } from "vitest"

const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const stub = createPhaserRuntimeStub()
    Object.assign(globalThis, { Phaser: stub })
    return stub
})
vi.mock("phaser", () => new Proxy({ __esModule: true }, {
    get: (target, key) => key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key],
    has: () => true,
}))

// This test file has its own isolated module graph. Remove only the optional
// entry before registry initialization, including when it is already absent.
vi.mock("../../src/game/creature/visual/CreatureVisualMigration", async (original) => {
    const fixture = await original<typeof import("../../src/game/creature/visual/CreatureVisualMigration")>()
    const list = fixture.RIG_ATLAS_MIGRATIONS as RigAtlasMigration[]
    const index = list.findIndex(({ name }) => name === "edno")
    if (index >= 0) list.splice(index, 1)
    return fixture
})

import "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { characterPortraitPath, RIG_ATLAS_MIGRATIONS, type RigAtlasMigration } from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { SVG_SPRITESHEET_ANIMATIONS } from "../../src/game/creature/visual/SvgSpritesheetLayout"
import { createCreatureScene } from "../support/creatureWorld"

it("boots and animates from edno.svg without Edno's atlas while preloading the remaining character atlases", () => {
    const load = { spritesheet: vi.fn(), atlas: vi.fn(), json: vi.fn(), svg: vi.fn() }
    const { scene, anims } = createCreatureScene({ load })
    CharacterRegistry.preloadVisuals(scene)
    expect(load.spritesheet).toHaveBeenCalledWith("edno", expect.stringMatching(/^spritesheets\/characters\/edno\.svg(?:\?|$)/), expect.objectContaining({ frameWidth: 64, frameHeight: 64 }))
    const atlases = load.atlas.mock.calls.map(([key]) => key)
    expect(atlases).not.toContain("edno")
    expect(load.json.mock.calls.some(([key]) => key === "edno-atlas-data")).toBe(false)
    for (const entry of RIG_ATLAS_MIGRATIONS) if (entry.kind === "character") expect(atlases).toContain(entry.name)
    expect(CreatureVisualRegistry.get("edno")).toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
    expect(characterPortraitPath("edno")).toBe("portraits/edno.webp")
    CharacterRegistry.create("edno", scene, "reverted")
    for (const row of SVG_SPRITESHEET_ANIMATIONS) {
        for (const facing of ["up", "down", "left", "right"]) expect(anims.get(`edno-${row.key}-${facing}`).frames).toHaveLength(row.usedFramesPerRow)
    }
})
