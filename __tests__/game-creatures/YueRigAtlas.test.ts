import { standardImpacts, standardClips } from "../support/rigClips"
import { characterPortraitPath } from "../../src/game/creature/visual/CreatureRigCatalog"
import { afterEach, describe, expect, it, vi } from "vitest"

const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return runtime
})

vi.mock("phaser", () => new Proxy({ __esModule: true }, {
    get: (target, key) => key === "default" ? phaser : key in target ? Reflect.get(target, key) : phaser[key],
    has: () => true,
}))

import "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { Fireball } from "../../src/game/objects/Projectile/Fireball"
import { createCombatArena } from "../support/combatArena"
import { committedAtlasJson } from "../support/creatureWorld"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"

const registered = CreatureVisualRegistry.get("yue")!
const ATTACKS = ["attacking1", "attacking2"] as const

afterEach(() => {
    CreatureVisualRegistry.register("yue", registered)
    vi.restoreAllMocks()
})

describe("Yue's rig combat visual", () => {
    it("plays her atlas by default, with the rig portrait; the avatar follows the catalog", () => {
        expect(registered).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(characterPortraitPath("yue")).toBe(`portraits/${"yue"}-rig.webp`)
    })

    it("keeps the frame count and the impact frame of each yue.svg attack in the atlas", () => {
        const atlas = committedAtlasJson("yue-atlas-data") as JsonAtlasData & { animations: Record<string, string[]> }
        const impacts = getJsonAtlasImpactFrames(atlas)
        for (const action of ATTACKS) {
            const svg = standardClips.find(({ key }) => key === action)!
            for (const direction of ["up", "left", "down", "right"]) {
                expect(atlas.animations[`${action}_${direction}`], `${action}_${direction}`).toHaveLength(svg.frameCount)
            }
            expect(impacts.get(action)).toBe(standardImpacts[action])
        }
    })

    it("alternates her attacks, one Fireball at each impact, without drawing gameplay random numbers", () => {
        const arena = createCombatArena()
        const { scene } = arena
        Object.assign(scene, { cache: { json: { get: committedAtlasJson } } })
        const warn = vi.spyOn(console, "warn")
        const yue = arena.addPlayer(CharacterRegistry.create("yue", scene, "yue"))
        const anims = scene.anims as unknown as FakeAnimationManager
        const count = anims.createCalls
        // A repeated unit shares the texture and the animations.
        arena.addPlayer(CharacterRegistry.create("yue", scene, "second-yue"))
        expect(anims.createCalls).toBe(count)

        const target = arena.addEnemy(MonsterRegistry.create("skeleton", scene), 64, 0)
        yue.target = target
        // Phaser.Math.RND also rolls the victory loot: the visual choice must not advance it.
        const random = [vi.spyOn(Phaser.Math.RND, "pick"), vi.spyOn(Phaser.Math.RND, "weightedPick")]
        const fireballs = () => new Set(arena.overlaps.map(({ projectile }) => projectile).filter((projectile) => projectile instanceof Fireball))
        const played: string[] = []

        for (let attack = 0; attack < 3; attack++) {
            yue.attacking = false
            yue.startAttack()
            const key = arena.lastPlay(yue)!
            const action = ATTACKS.find((name) => key === `yue-${name}-${yue.facing}`)!
            played.push(action)
            const impact = yue.getAttackAnimationImpactFrame(action)
            expect(impact).toBe(standardImpacts[action])
            const frames = anims.get(key).frames
            expect(frames).toHaveLength(standardClips.find(({ key: name }) => name === action)!.frameCount)
            for (let index = 1; index <= frames.length; index++) {
                yue.emit("animationupdate", { key }, { index })
                expect(fireballs().size).toBe(attack + (index < impact ? 0 : 1))
            }
            yue.emit("animationcomplete", { key })
        }

        expect(played).toEqual(["attacking1", "attacking2", "attacking1"])
        for (const spy of random) expect(spy).not.toHaveBeenCalled()
        expect(warn.mock.calls.flat().join(" ")).not.toContain("Missing creature animation")
        // Each Fireball leaves Yue's position.
        for (const fireball of fireballs()) expect(fireball.owner).toBe(yue)
    })
})
