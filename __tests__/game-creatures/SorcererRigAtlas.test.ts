import { afterEach, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"

const { runtime, fire, storms } = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    Object.assign(globalThis, { Phaser: runtime })
    return { runtime, fire: vi.fn(), storms: [] as { caster: { anims: unknown }; playedBefore: string[] }[] }
})

vi.mock("phaser", () => new Proxy({ __esModule: true }, {
    get: (target, key) => key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key],
    has: () => true,
}))
vi.mock("../../src/game/objects/Projectile/IceShard", () => ({ IceShard: class { fire = fire } }))
// The storm records which animations its caster had started when it appeared.
vi.mock("../../src/game/fx/Blizzard", () => ({
    Blizzard: class {
        constructor(caster: { play: { mock?: { calls: unknown[][] } } }) {
            const calls = caster.play.mock?.calls ?? []
            storms.push({ caster: caster as never, playedBefore: calls.map(([config]) => (typeof config === "string" ? config : (config as { key: string }).key)) })
        }
    },
}))

import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { migratedCreatureVisual } from "../../src/game/creature/visual/migratedCreatureVisual"
import type { RigAtlasMigration } from "../../src/game/creature/visual/CreatureVisualMigration"
import { LPC_SPELLCASTER_ROWS, LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { createCreatureScene } from "../support/creatureWorld"

afterEach(() => {
    CreatureVisualRegistry.register("jadis", migratedCreatureVisual("jadis", new Set()))
    vi.restoreAllMocks()
    fire.mockClear()
    storms.length = 0
})

it.each([
    ["atlas", new Set<string>()],
    ["legacy LPC", new Set(["jadis"])],
])("holds the %s casting loop while the Blizzard channel lasts", (_visual, legacy) => {
    CreatureVisualRegistry.register("jadis", migratedCreatureVisual("jadis", legacy))
    const { scene, anims } = createCreatureScene({ state: "fighting" })
    const jadis = CharacterRegistry.create("jadis", scene, "channel-jadis")
    jadis.refreshStats()
    jadis.target = CharacterRegistry.create("arthas", scene, "storm-target")
    const play = vi.fn(() => jadis)
    Object.assign(jadis, { play })
    vi.spyOn(jadis, "updateFacingDirection").mockImplementation(() => { jadis.facing = "left" })
    const casting = creatureAnimationKey("jadis", "casting", "left")
    const idle = creatureAnimationKey("jadis", "idle", "left")
    const played = () => play.mock.calls.map(([config]) => (typeof config === "string" ? config : (config as { key: string }).key))

    jadis.castAbility()
    expect(anims.get(casting)?.frames.length).toBeGreaterThan(0)
    expect(storms).toHaveLength(1)
    expect(storms[0].playedBefore).toEqual([casting])
    expect(play).toHaveBeenLastCalledWith({ key: casting, repeat: -1 }, true)

    // Losing the target mid-storm keeps the channel pose.
    jadis.idle()
    expect(played().at(-1)).toBe(casting)

    // The storm ends and releases her (what `Blizzard` does on destroy).
    jadis.stopChanneling()
    expect(played().at(-1)).toBe(idle)
    expect([jadis.attackLocked, jadis.manaLocked, jadis.moveLocked]).toEqual([false, false, false])
    jadis.stopChanneling()
    expect(played().filter((key) => key === idle)).toHaveLength(1)
})

it("falls back to the LPC sheet and the legacy portrait once her migration entry is removed", async () => {
    vi.resetModules()
    const migration = await import("../../src/game/creature/visual/CreatureVisualMigration")
    const entries = migration.RIG_ATLAS_MIGRATIONS as RigAtlasMigration[]
    const index = entries.findIndex((entry) => entry.name === "jadis")
    expect(index).toBeGreaterThanOrEqual(0)
    entries.splice(index, 1)

    const { CharacterRegistry: Registry } = await import("../../src/game/creature/CharacterRegistry")
    const { CreatureVisualRegistry: Visuals } = await import("../../src/game/creature/visual/CreatureVisualRegistry")
    const { JsonAtlasCreatureVisualDefinition } = await import("../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition")
    const { SpritesheetCreatureVisualDefinition } = await import("../../src/game/creature/visual/SpritesheetCreatureVisualDefinition")
    const { createCreatureScene: freshScene } = await import("../support/creatureWorld")

    const visual = Visuals.get("jadis")
    expect(visual).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
    expect(visual).not.toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
    const { scene, anims } = freshScene()
    const jadis = Registry.create("jadis", scene, "unmigrated-jadis")
    expect(jadis.name).toBe("jadis")
    const shoot = LPC_SPELLCASTER_ROWS.find((row) => row.key === "casting")!
    expect(anims.get(creatureAnimationKey("jadis", "casting", "up")).frames.map((frame) => frame.textureFrame)[0]).toBe(shoot.startingFrame)
    expect(migration.characterPortraitPath("jadis", new Set())).toBe(migration.legacyPortraitPath("jadis"))
    expect(migration.characterPortraitPath("jadis", new Set(["jadis"]))).toBe(migration.legacyPortraitPath("jadis"))
    vi.resetModules()
})

it.each([1, 2])("fires a single IceShard at the atlas impact of attack %i", (variant) => {
    const { scene, anims } = createCreatureScene({ state: "fighting" })
    const jadis = CharacterRegistry.create("jadis", scene, "jadis-test")
    jadis.refreshStats()
    const target = CharacterRegistry.create("arthas", scene, "target")
    jadis.target = target
    const play = vi.fn(() => jadis)
    Object.assign(jadis, { anims: { get: () => null }, play })
    vi.spyOn(jadis, "updateFacingDirection").mockImplementation(() => { jadis.facing = "down" })
    vi.spyOn(Phaser.Math.RND, "weightedPick").mockReturnValue(variant)

    const action = `attacking${variant}`
    const key = creatureAnimationKey("jadis", action, "down")
    const atlas = JSON.parse(readFileSync(join(process.cwd(), "public/assets/spritesheets/characters/jadis-rig.json"), "utf8"))
    const impact = atlas.clips[`${action}_down`].impactFrame
    jadis.startAttack()
    expect(play).toHaveBeenCalledWith(expect.objectContaining({ key, frameRate: anims.get(key).frames.length * jadis.getAttackingSpeed() }), true)
    for (let index = 1; index <= anims.get(key).frames.length; index++) {
        jadis.emit("animationupdate", { key }, { index })
        expect(fire).toHaveBeenCalledTimes(index < impact ? 0 : 1)
    }
    jadis.emit("animationcomplete")
    expect(fire).toHaveBeenCalledExactlyOnceWith(target)
    expect(jadis.attacking).toBe(false)
    const createCalls = anims.createCalls
    CharacterRegistry.create("jadis", scene, "jadis-copy")
    expect(anims.createCalls).toBe(createCalls)
    expect([...anims.animations.keys()].filter((name) => name.startsWith("jadis-"))).toHaveLength(20)
})

it("uses Jadis's spellcast and shoot rows on the LPC sheet after reversal", () => {
    CreatureVisualRegistry.register("jadis", migratedCreatureVisual("jadis", new Set(["jadis"])))
    const { scene, anims } = createCreatureScene()
    const jadis = CharacterRegistry.create("jadis", scene, "legacy-jadis")
    for (const row of LPC_SPELLCASTER_ROWS) {
        for (const [column, direction] of (["up", "left", "down", "right"] as const).entries()) {
            const start = row.startingFrame + column * LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW
            const animation = anims.get(creatureAnimationKey("jadis", row.key, direction))
            expect(animation.frames.map((frame) => frame.textureFrame)).toEqual(Array.from({ length: row.usedFramesPerRow }, (_, index) => start + index))
        }
        if (row.impactFrame !== undefined) expect(jadis.getAttackAnimationImpactFrame(row.key)).toBe(row.impactFrame)
    }
})
