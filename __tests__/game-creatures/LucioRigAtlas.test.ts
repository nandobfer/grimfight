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
import { PoisonBubble } from "../../src/game/objects/Projectile/PoisonBubble"
import type { Creature } from "../../src/game/creature/Creature"
import { createCombatArena } from "../support/combatArena"
import { committedAtlasJson } from "../support/creatureWorld"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"

const registered = CreatureVisualRegistry.get("lucio")!
const ATTACKS = ["attacking1", "attacking2"] as const
const DIRECTIONS = ["up", "left", "down", "right"] as const
const referenceFrames = (action: string) => standardClips.find(({ key }) => key === action)!.frameCount

const CASTING_FRAME_RATE = 14

afterEach(() => {
    CreatureVisualRegistry.register("lucio", registered)
    vi.restoreAllMocks()
})

/** Records the full `play` config (the arena only keeps the key). */
function recordPlayConfigs(creature: Creature) {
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

function setupLucio() {
    const arena = createCombatArena()
    const { scene } = arena
    Object.assign(scene, { cache: { json: { get: committedAtlasJson } } })
    const lucio = arena.addPlayer(CharacterRegistry.create("lucio", scene, "lucio"))
    const target = arena.addEnemy(MonsterRegistry.create("skeleton", scene), 64, 0)
    lucio.target = target
    return { arena, scene, lucio, anims: scene.anims as unknown as FakeAnimationManager }
}

describe("Lucio's rig combat visual", () => {
    it("plays his atlas by default, with the rig portrait; the avatar follows the catalog", () => {
        expect(registered).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(characterPortraitPath("lucio")).toBe(`portraits/${"lucio"}-rig.webp`)
    })

    it("keeps the frame count and the impact frame of each lucio.svg attack, and the frame count of its casting, in the atlas", () => {
        const atlas = committedAtlasJson("lucio-atlas-data") as JsonAtlasData & { animations: Record<string, string[]> }
        const impacts = getJsonAtlasImpactFrames(atlas)
        for (const action of [...ATTACKS, "casting"] as const) {
            for (const direction of DIRECTIONS) {
                expect(atlas.animations[`${action}_${direction}`], `${action}_${direction}`).toHaveLength(referenceFrames(action))
            }
        }
        for (const action of ATTACKS) expect(impacts.get(action)).toBe(standardImpacts[action])
    })

    it("alternates his attacks, one poison bubble at each impact, without drawing gameplay random numbers", () => {
            const { arena, scene, lucio, anims } = setupLucio()
            const warn = vi.spyOn(console, "warn")
            const count = anims.createCalls
            // A repeated unit shares the texture and the animations.
            arena.addPlayer(CharacterRegistry.create("lucio", scene, "second-lucio"))
            expect(anims.createCalls).toBe(count)

            // Phaser.Math.RND also rolls the victory loot: the visual choice must not advance it.
            const random = [vi.spyOn(Phaser.Math.RND, "pick"), vi.spyOn(Phaser.Math.RND, "weightedPick")]
            const fired: { x: number; y: number }[] = []
            vi.spyOn(PoisonBubble.prototype, "fire").mockImplementation(function (this: PoisonBubble) {
                fired.push({ x: this.x, y: this.y })
                return this as never
            })
            const played: string[] = []

            for (let attack = 0; attack < 3; attack++) {
                lucio.attacking = false
                lucio.startAttack()
                const key = arena.lastPlay(lucio)!
                const action = ATTACKS.find((name) => key === `lucio-${name}-${lucio.facing}`)!
                played.push(action)
                const impact = lucio.getAttackAnimationImpactFrame(action)
                expect(impact).toBe(standardImpacts[action])
                const frames = anims.get(key).frames
                expect(frames).toHaveLength(referenceFrames(action))
                for (let index = 1; index <= frames.length; index++) {
                    lucio.emit("animationupdate", { key }, { index })
                    expect(fired).toHaveLength(attack + (index < impact ? 0 : 1))
                }
                lucio.emit("animationcomplete", { key })
            }

            expect(played).toEqual(["attacking1", "attacking2", "attacking1"])
            for (const spy of random) expect(spy).not.toHaveBeenCalled()
            expect(warn.mock.calls.flat().join(" ")).not.toContain("Missing creature animation")
        }
    )

    it("plays the Poison Nova casting by name in his facing direction, lasting on screen as long across runs", () => {
            const { lucio, anims } = setupLucio()
            const configs = recordPlayConfigs(lucio)
            const bubbles = vi.spyOn(PoisonBubble.prototype, "fireAtAngle").mockImplementation(function (this: PoisonBubble) {
                return this as never
            })
            lucio.castAbility()
            const casting = configs.find(({ key }) => key === `lucio-casting-${lucio.facing}`)
            expect(casting).toBeDefined()
            expect(casting!.repeat).toBe(0)
            expect(casting!.frameRate).toBe(CASTING_FRAME_RATE)
            // Every bubble of the nova leaves at once, when the casting starts, from the point the attack
            // bubble also leaves (above Lucio), toward evenly spaced directions around the full circle.
            expect(bubbles.mock.calls.length).toBeGreaterThan(1)
            const step = (Math.PI * 2) / bubbles.mock.calls.length
            const angles = bubbles.mock.calls.map(([angle]) => ((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)).sort((a, b) => a - b)
            angles.forEach((angle, index) => expect(angle).toBeCloseTo(angles[0] + index * step, 9))
            for (const [, x, y] of bubbles.mock.calls) expect({ x, y }).toEqual({ x: lucio.x, y: lucio.y - 16 })
            bubbles.mockRestore()
            const duration = anims.get(casting!.key).frames.length / casting!.frameRate!
        const castingSeconds = referenceFrames("casting") / CASTING_FRAME_RATE
        expect(duration).toBeCloseTo(castingSeconds, 9)
    })
})
