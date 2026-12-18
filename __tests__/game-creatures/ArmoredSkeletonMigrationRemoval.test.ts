import "../support/skeletonRuntime"
import { expect, it, vi } from "vitest"
import "../../src/game/scenes/Game"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { SpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { createCreatureScene } from "../support/creatureWorld"

vi.mock("../../src/game/creature/visual/CreatureVisualMigration", async importOriginal => {
    const original = await importOriginal<typeof import("../../src/game/creature/visual/CreatureVisualMigration")>()
    const list = original.RIG_ATLAS_MIGRATIONS.filter(m => m.name !== "armored_skeleton")
    return { ...original, RIG_ATLAS_MIGRATIONS: list, rigAtlasMigration: (name: string) => list.find(m => m.name === name) }
})

it("boots with the original armored sheet alone when its migration is removed", () => {
    const name = "armored_skeleton"
    expect(CreatureVisualRegistry.get(name)).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
    expect(CreatureVisualRegistry.get("skeleton")).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
    const { scene, anims } = createCreatureScene()
    const spritesheet = vi.fn()
    Object.assign(scene, { load: { spritesheet } })
    CreatureVisualRegistry.preload([name], scene)
    expect(spritesheet.mock.calls[0][1].split("?")[0]).toBe(`spritesheets/monsters/${name}.png`)
    MonsterRegistry.create(name, scene)
    expect(anims.exists(`${name}-attacking2-down`)).toBe(true)
    expect(anims.exists(`${name}-casting-down`)).toBe(false)
})
