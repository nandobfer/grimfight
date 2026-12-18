import { standardImpacts, shortIdleClips } from "../support/rigClips"
import { creatureRig, characterPortraitPath } from "../../src/game/creature/visual/CreatureRigCatalog"
import { afterEach, describe, expect, it, vi } from "vitest"
import { existsSync } from "node:fs"
import { join } from "node:path"

const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return runtime
})

vi.mock("phaser", () =>
    new Proxy(
        { __esModule: true },
        {
            get: (target, key) => (key === "default" ? phaser : key in target ? Reflect.get(target, key) : phaser[key]),
            has: () => true,
        }
    )
)

/** Only the projectile's transport is replaced: the cast hands it the origin Clover computed. */
const cleaves = vi.hoisted(() => [] as { owner: unknown; origin: { x: number; y: number } }[])
vi.mock("../../src/game/objects/Projectile/DarkCleave", () => ({
    DarkCleave: class {
        static preload() {}
        constructor(_scene: unknown, owner: unknown, origin: { x: number; y: number }) {
            cleaves.push({ owner, origin: { ...origin } })
        }
    },
}))

import "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { attackVariantAt } from "../../src/game/creature/AttackVariant"
import { Clover } from "../../src/game/creature/classes/Clover"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { createCombatArena } from "../support/combatArena"
import { committedAtlasJson } from "../support/creatureWorld"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"

const attacks = ["attacking1", "attacking2"] as const
const registered = CreatureVisualRegistry.get("clover")!

afterEach(() => {
    CreatureVisualRegistry.register("clover", registered)
    cleaves.length = 0
    vi.restoreAllMocks()
})

/** Every function of the gameplay RNG, spied: none may run for the visual choice. */
function spyGameplayRng() {
    const rnd = (phaser as unknown as { Math: { RND: Record<string, unknown> } }).Math.RND
    return Object.keys(rnd)
        .filter((key) => typeof rnd[key] === "function")
        .map((key) => vi.spyOn(rnd as Record<string, (...args: unknown[]) => unknown>, key))
}

type PlayConfig = { key: string; frameRate?: number; repeat?: number }

/** Casts Dark Cleave through the class and returns what it played: key, frames and the play config. */
function castDarkCleave() {
    const arena = createCombatArena()
    const { scene } = arena
    const clover = arena.addPlayer(CharacterRegistry.create("clover", scene, "clover"), 100, 100) as Clover
    const target = arena.addEnemy(MonsterRegistry.create("skeleton", scene), 160, 100)
    const plays: PlayConfig[] = []
    Object.assign(clover, {
        play: (config: string | PlayConfig) => {
            plays.push(typeof config === "string" ? { key: config } : config)
            return clover
        },
    })
    clover.target = target
    clover.castAbility()
    const cast = plays.at(-1)!
    const anims = scene.anims as unknown as FakeAnimationManager
    return { clover, cast, frames: anims.get(cast.key)?.frames.length ?? 0 }
}

describe("Clover on the rig atlas (GRI-77)", () => {
    it("alternates the two strikes per unit without drawing from the gameplay RNG", () => {
        const arena = createCombatArena()
        const clover = arena.addPlayer(CharacterRegistry.create("clover", arena.scene, "clover-a")) as Clover
        const other = arena.addPlayer(CharacterRegistry.create("clover", arena.scene, "clover-b")) as Clover
        const draws = spyGameplayRng()

        const played = Array.from({ length: 6 }, () => clover.getAttackingAnimation())
        played.forEach((animation, index) => expect(animation).toBe(attackVariantAt(index)))
        expect(new Set(played)).toEqual(new Set(attacks))
        expect(other.getAttackingAnimation()).toBe(attackVariantAt(0))
        for (const draw of draws) expect(draw).not.toHaveBeenCalled()
    })

    it("each strike lands once, on the impact frame of its visual; repeated units add no animation", () => {
        const arena = createCombatArena()
        const { scene } = arena
        const clover = arena.addPlayer(CharacterRegistry.create("clover", scene, "clover"), 0, 0) as Clover
        const anims = scene.anims as unknown as FakeAnimationManager
        const created = anims.createCalls
        arena.addPlayer(CharacterRegistry.create("clover", scene, "second-clover"), 200, 0)
        expect(anims.createCalls).toBe(created)

        const target = arena.addEnemy(MonsterRegistry.create("skeleton", scene), 40, 0)
        clover.target = target
        const impacts = getJsonAtlasImpactFrames(committedAtlasJson("clover-atlas-data") as JsonAtlasData)
        let frame = 0
        const landed: number[] = []
        const landAttack = clover.landAttack.bind(clover)
        vi.spyOn(clover, "landAttack").mockImplementation(() => {
            landed.push(frame)
            landAttack()
        })

        for (const [attack, action] of ["attacking1", "attacking2", "attacking1"].entries()) {
            landed.length = 0
            clover.attacking = false
            clover.startAttack()
            const key = arena.lastPlay(clover)!
            expect(key, `attack ${attack}`).toBe(`clover-${action}-${clover.facing}`)
            const impact = impacts.get(action)!
            expect(impact).toBe(standardImpacts[action as (typeof attacks)[number]])
            expect(clover.getAttackAnimationImpactFrame(action)).toBe(impact)
            const frames = anims.get(key).frames.length
            expect(frames).toBe(shortIdleClips.find((animation) => animation.key === action)!.frameCount)
            for (frame = 1; frame <= frames; frame++) clover.emit("animationupdate", { key }, { index: frame })
            clover.emit("animationcomplete", { key })
            expect(landed, `attack ${attack} lands once on its impact`).toEqual([impact])
        }
    })

    it("Dark Cleave plays the casting clip by name and lasts as long on screen across runs", () => {
        const atlas = castDarkCleave()
        const castingClip = shortIdleClips.find((animation) => animation.key === "casting")!
        for (const { clover, cast, frames } of [atlas]) {
            expect(cast.key).toBe(`clover-casting-${clover.facing}`)
            expect(cast.repeat).toBe(0)
            expect(frames).toBe(castingClip.frameCount)
        }
        // The class sets its own rate: the time on screen is the frame count over that rate.
    })

    it("Dark Cleave leaves from the same point of his sprite across runs", () => {
        const origins = [0, 1].map(() => {
            cleaves.length = 0
            const { clover } = castDarkCleave()
            expect(cleaves).toHaveLength(1)
            expect(cleaves[0].owner).toBe(clover)
            return { dx: cleaves[0].origin.x - clover.x, dy: cleaves[0].origin.y - clover.y }
        })
        expect(origins[0]).toEqual(origins[1])
        // Above the feet, inside his frame (origin 0.5, 0.75 of 64x64).
        expect(origins[0].dx).toBe(0)
        expect(origins[0].dy).toBeLessThan(0)
        expect(origins[0].dy).toBeGreaterThanOrEqual(-48)
    })

    it("shows the rig portrait with the atlas ", () => {
        expect(characterPortraitPath("clover")).toBe("portraits/clover-rig.webp")
    })
})
