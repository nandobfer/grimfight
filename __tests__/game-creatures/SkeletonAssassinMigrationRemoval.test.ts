import { expect, it, vi } from "vitest"

vi.mock("phaser", async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    Object.assign(globalThis, { Phaser: runtime })
    return new Proxy({ default: runtime }, { get: (_, key) => key === "default" ? runtime : runtime[key], has: () => true })
})

vi.mock("../../src/game/creature/visual/CreatureVisualMigration", async importOriginal => {
    const actual = await importOriginal<typeof import("../../src/game/creature/visual/CreatureVisualMigration")>()
    const list = actual.RIG_ATLAS_MIGRATIONS.filter(m => m.name !== "skeleton_assassin")
    return { ...actual, RIG_ATLAS_MIGRATIONS: list, rigAtlasMigration: (name: string) => list.find(m => m.name === name) }
})

import { Game } from "../../src/game/scenes/Game"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { createCreatureScene } from "../support/creatureWorld"

void Game
it("boots from the Assassin LPC alone after removal and still loads the Skeleton atlas", () => {
    const load = { spritesheet: vi.fn(), atlas: vi.fn(), json: vi.fn() }
    CreatureVisualRegistry.preload(["skeleton_assassin", "skeleton"], { load } as unknown as Phaser.Scene)
    expect(load.spritesheet).toHaveBeenCalledWith("skeleton_assassin", expect.stringMatching(/monsters\/skeleton_assassin\.png(\?|$)/), expect.objectContaining({ frameWidth: 64 }))
    expect(load.atlas.mock.calls.map(([key]) => key)).toEqual(["skeleton"])
    expect(load.json.mock.calls.map(([key]) => key)).toEqual(["skeleton-atlas-data"])
    const { scene, anims } = createCreatureScene()
    MonsterRegistry.create("skeleton_assassin", scene)
    expect(anims.exists("skeleton_assassin-walking-down")).toBe(true)
    expect(anims.exists("skeleton_assassin-casting-down")).toBe(false)
})
