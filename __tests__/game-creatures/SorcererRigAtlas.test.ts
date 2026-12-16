import { afterEach, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"

const { runtime, fire } = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    Object.assign(globalThis, { Phaser: runtime })
    return { runtime, fire: vi.fn() }
})

vi.mock("phaser", () => new Proxy({ __esModule: true }, {
    get: (target, key) => key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key],
    has: () => true,
}))
vi.mock("../../src/game/objects/Projectile/IceShard", () => ({ IceShard: class { fire = fire } }))

import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { migratedCreatureVisual } from "../../src/game/creature/visual/migratedCreatureVisual"
import { LPC_SPELLCASTER_ROWS, LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { createCreatureScene } from "../support/creatureWorld"

afterEach(() => {
    CreatureVisualRegistry.register("jadis", migratedCreatureVisual("jadis", new Set()))
    vi.restoreAllMocks()
    fire.mockClear()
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
