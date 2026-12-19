import { standardImpacts, shortIdleClips } from "../support/rigClips"
import { creatureRig, characterPortraitPath, CREATURE_RIG_CATALOG } from "../../src/game/creature/visual/CreatureRigCatalog"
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

import "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { attackVariantAt } from "../../src/game/creature/AttackVariant"
import { Nala } from "../../src/game/creature/classes/Nala"
import { EventBus } from "../../src/game/tools/EventBus"
import { NALA_SERPENT_COUNT, NALA_SERPENT_SPAWN_RISE } from "../../src/game/creature/classes/NalaSerpents"
import { Arrow } from "../../src/game/objects/Projectile/Arrow"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { createCombatArena } from "../support/combatArena"
import { committedAtlasJson } from "../support/creatureWorld"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"

const attacks = ["attacking1", "attacking2"] as const
const directions = ["up", "left", "down", "right"] as const
const registered = CreatureVisualRegistry.get("nala")!

afterEach(() => {
    EventBus.emit('gamestate', 'idle')
    CreatureVisualRegistry.register("nala", registered)
    vi.restoreAllMocks()
})

/** Every function of the gameplay RNG, spied: none may run for the visual choice. */
function spyGameplayRng() {
    const rnd = (phaser as unknown as { Math: { RND: Record<string, unknown> } }).Math.RND
    return Object.keys(rnd)
        .filter((key) => typeof rnd[key] === "function")
        .map((key) => vi.spyOn(rnd as Record<string, (...args: unknown[]) => unknown>, key))
}

/** Records the play configs of a creature (the arena keeps only the keys). */
function recordPlays(creature: Nala) {
    const configs: { key: string; frameRate?: number; repeat?: number }[] = []
    const play = creature.play.bind(creature)
    Object.assign(creature, {
        play: (config: string | { key: string; frameRate?: number; repeat?: number }, ignoreIfPlaying?: boolean) => {
            configs.push(typeof config === "string" ? { key: config } : config)
            return play(config, ignoreIfPlaying)
        },
    })
    return configs
}

describe("Nala on the rig atlas (GRI-80)", () => {
    it("the atlas lands each attack on the impact frame of nala.svg", () => {
        const impacts = getJsonAtlasImpactFrames(committedAtlasJson("nala-atlas-data") as JsonAtlasData)
        for (const action of attacks) expect(impacts.get(action), action).toBe(standardImpacts[action])
    })

    it("alternates the two shots per unit without drawing from the gameplay RNG", () => {
        const arena = createCombatArena()
        const nala = arena.addPlayer(CharacterRegistry.create("nala", arena.scene, "nala-a")) as Nala
        const other = arena.addPlayer(CharacterRegistry.create("nala", arena.scene, "nala-b")) as Nala
        const draws = spyGameplayRng()

        const played = Array.from({ length: 6 }, () => nala.getAttackingAnimation())
        played.forEach((animation, index) => expect(animation).toBe(attackVariantAt(index)))
        expect(new Set(played)).toEqual(new Set(attacks))
        expect(other.getAttackingAnimation()).toBe(attackVariantAt(0))
        for (const draw of draws) expect(draw).not.toHaveBeenCalled()
    })

    it("each shot fires exactly one arrow, on the impact frame of its visual, which hits the target; repeated units add no animation", () => {
        const arena = createCombatArena()
        const { scene } = arena
        const nala = arena.addPlayer(CharacterRegistry.create("nala", scene, "nala"), 0, 0) as Nala
        const anims = scene.anims as unknown as FakeAnimationManager
        const created = anims.createCalls
        arena.addPlayer(CharacterRegistry.create("nala", scene, "second-nala"), 200, 0)
        expect(anims.createCalls).toBe(created)

        const target = arena.addEnemy(MonsterRegistry.create("skeleton", scene), 120, 0)
        nala.target = target
        // Every Arrow Nala creates registers its overlaps: one per projectile, whatever the frame.
        const arrows = () => new Set(arena.overlaps.map((overlap) => overlap.projectile).filter((projectile) => projectile instanceof Arrow && projectile.owner === nala))

        for (const [attack, action] of ["attacking1", "attacking2", "attacking1"].entries()) {
            nala.attacking = false
            const before = arrows().size
            const fired: number[] = []
            nala.startAttack()
            const key = arena.lastPlay(nala)!
            expect(key, `attack ${attack}`).toBe(`nala-${action}-${nala.facing}`)
            const impact = standardImpacts[action as (typeof attacks)[number]]
            expect(nala.getAttackAnimationImpactFrame(action)).toBe(impact)
            const frames = anims.get(key).frames.length
            expect(frames).toBe(shortIdleClips.find((animation) => animation.key === action)!.frameCount)
            for (let frame = 1; frame <= frames; frame++) {
                const count = arrows().size
                nala.emit("animationupdate", { key }, { index: frame })
                for (let added = arrows().size - count; added > 0; added--) fired.push(frame)
            }
            nala.emit("animationcomplete", { key })
            // No arrow before the impact frame, exactly one on it, none after it.
            expect(fired, `attack ${attack} fires one arrow on its impact`).toEqual([impact])
            expect(arrows().size).toBe(before + 1)

            // In active combat the arrow reaches the isolated target and wounds it.
            const health = target.health
            arena.resolveProjectiles()
            expect(target.health, `attack ${attack} arrow hits`).toBeLessThan(health)
            target.health = target.maxHealth
        }
    })

    it("the cast plays as many frames as the casting contract, at the class's own rate, in every direction", () => {
        const arena = createCombatArena()
        const { scene } = arena
        const nala = arena.addPlayer(CharacterRegistry.create("nala", scene, "nala"), 0, 0) as Nala
        const anims = scene.anims as unknown as FakeAnimationManager
        const casting = shortIdleClips.find((animation) => animation.key === "casting")!
        for (const direction of directions) {
            expect(anims.get(`nala-casting-${direction}`).frames, direction).toHaveLength(casting.frameCount)
        }

        nala.target = arena.addEnemy(MonsterRegistry.create("skeleton", scene), 120, 0)
        const configs = recordPlays(nala)
        nala.castAbility()
        const cast = configs.find((config) => config.key === `nala-casting-${nala.facing}`)
        expect(cast).toBeDefined()
        // One shot at the class's rate: on screen it lasts frames / rate, the same across runs.
        expect(cast!.repeat).toBe(0)
        expect(cast!.frameRate).toBeGreaterThan(0)
        expect(anims.get(cast!.key).frames.length / cast!.frameRate!).toBe(casting.frameCount / cast!.frameRate!)
    })

    it("Serpent Volley releases every serpent from Nala's own position", () => {
        const arena = createCombatArena()
        const { scene } = arena
        const nala = arena.addPlayer(CharacterRegistry.create("nala", scene, "nala"), 80, 60) as Nala
        nala.target = arena.addEnemy(MonsterRegistry.create("skeleton", scene), 200, 60)
        const zones: { x: number; y: number }[] = []
        // The serpents' hitboxes are the zones the scene adds: record where each one is created.
        const add = scene.add
        const zone = (x: number, y: number, width: number, height: number) => {
            zones.push({ x, y })
            return add.zone(x, y, width, height)
        }
        Object.assign(scene, { add: new Proxy(add, { get: (target, key) => (key === "zone" ? zone : Reflect.get(target, key)) }) })

        nala.castAbility()

        expect(zones).toHaveLength(NALA_SERPENT_COUNT)
        // Every serpent leaves from her chest: her position, the configured rise above it, inside her frame.
        for (const spawn of zones) expect(spawn).toEqual({ x: nala.x, y: nala.y - NALA_SERPENT_SPAWN_RISE })
        expect(NALA_SERPENT_SPAWN_RISE).toBeGreaterThan(0)
        expect(NALA_SERPENT_SPAWN_RISE).toBeLessThan(nala.height * nala.originY)
    })

    it("shows the rig portrait with the atlas ", () => {
        expect(characterPortraitPath("nala")).toBe("portraits/nala-rig.webp")
    })
})
