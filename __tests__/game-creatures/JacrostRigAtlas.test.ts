import { standardImpacts, standardClips, impactFraction } from "../support/rigClips"
import { RIG_TIMING } from "../../scripts/creature-rig/reference"
import { creatureRig, characterPortraitPath } from "../../src/game/creature/visual/CreatureRigCatalog"
import { afterEach, describe, expect, it, vi } from "vitest"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return { runtime }
})

vi.mock("phaser", () => {
    const runtime = phaser.runtime
    return new Proxy(
        { __esModule: true },
        {
            get: (target, key) => (key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key]),
            has: () => true,
        }
    )
})

import { Game } from "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { Jacrost } from "../../src/game/creature/classes/Jacrost"
import { attackVariantAt } from "../../src/game/creature/AttackVariant"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { getJsonAtlasClipFrameRate, getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { JACROST_POSES, JACROST_SKIN } from "../../assets-src/creatures/jacrost/jacrost.skin"
import { createCreatureScene } from "../support/creatureWorld"

void Game

const directions = ["up", "left", "down", "right"] as const
const attacks = ["attacking1", "attacking2"] as const
const loops = ["idle", "walking", "casting"] as const
const registered = CreatureVisualRegistry.get("jacrost")!

function publicFile(path: string): string {
    return join(process.cwd(), "public/assets", path)
}

function jacrostAtlas(): JsonAtlasData {
    return JSON.parse(readFileSync(publicFile(creatureRig("jacrost").atlasPath), "utf8")) as JsonAtlasData
}

function buildJacrost(scene: Game, id = `jacrost-${Math.random()}`): Jacrost {
    return CharacterRegistry.create("jacrost", scene, id) as Jacrost
}

function referenceClip(key: (typeof standardClips)[number]["key"]) {
    return standardClips.find((animation) => animation.key === key)!
}

afterEach(() => {
    CreatureVisualRegistry.register("jacrost", registered)
    vi.restoreAllMocks()
})

describe("Jacrost on the rig atlas (GRI-73)", () => {
    it("names his creature and the SVG it replaced, with 64x64 source frames for every action and direction", () => {
        const atlas = jacrostAtlas()
        const meta = atlas.meta as { creature?: string }
        expect(meta.creature).toBe("jacrost")
        for (const action of [...loops, ...attacks]) {
            for (const direction of directions) {
                const frames = atlas.animations?.[`${action}_${direction}`]
                expect(frames?.length, `${action}_${direction}`).toBeGreaterThan(0)
                for (const name of frames!) expect(atlas.frames[name]?.sourceSize, name).toEqual({ w: 64, h: 64 })
            }
        }
    })

    it("keeps the SVG timing: each attack has the expected frame count and impact frame, each loop its length within one tick", () => {
        const atlas = jacrostAtlas()
        const impacts = getJsonAtlasImpactFrames(atlas)
        for (const action of attacks) {
            const frames = atlas.animations![`${action}_down`]
            expect(frames, action).toHaveLength(referenceClip(action).frameCount)
            expect(impacts.get(action), action).toBe(standardImpacts[action])
            expect(impactFraction(impacts.get(action)!, frames.length)).toBeCloseTo(RIG_TIMING.standard.impactFractions[action])
        }
        for (const action of loops) {
            const frames = atlas.animations![`${action}_down`]
            const rate = getJsonAtlasClipFrameRate(atlas, `${action}_down`, 0)
            expect(Math.abs(frames.length / rate - RIG_TIMING.standard.cycles[action]), action).toBeLessThanOrEqual(1 / rate + 1e-9)
        }
    })

    it("plays every action from the atlas, with the impact frames the atlas declares", () => {
        const { scene, anims } = createCreatureScene()
        const jacrost = buildJacrost(scene)
        const atlas = jacrostAtlas()
        const impacts = getJsonAtlasImpactFrames(atlas)
        for (const action of [...loops, ...attacks]) {
            for (const direction of directions) {
                const frames = anims.get(creatureAnimationKey("jacrost", action, direction)).frames
                expect(frames.map((frame) => frame.textureFrame), `${action}_${direction}`).toEqual(atlas.animations![`${action}_${direction}`])
            }
        }
        for (const action of attacks) expect(jacrost.getAttackAnimationImpactFrame(action)).toBe(impacts.get(action))
    })

    it("repeated units add no animation or texture", () => {
        const { scene, anims } = createCreatureScene()
        buildJacrost(scene, "jacrost-1")
        const created = anims.createCalls
        for (let copy = 0; copy < 4; copy++) buildJacrost(scene, `jacrost-copy-${copy}`)
        expect(anims.createCalls).toBe(created)
        expect(CreatureVisualRegistry.get("jacrost")?.textureKey).toBe("jacrost")
    })

    it("alternates his two strikes per unit without drawing from the gameplay RNG that rolls the loot", () => {
        const rnd = (phaser.runtime as unknown as { Math: { RND: Record<string, unknown> } }).Math.RND
        const draws = Object.keys(rnd)
            .filter((key) => typeof rnd[key] === "function")
            .map((key) => vi.spyOn(rnd as Record<string, (...args: unknown[]) => unknown>, key))
        const { scene } = createCreatureScene()
        const jacrost = buildJacrost(scene)
        const other = buildJacrost(scene)
        for (const draw of draws) draw.mockClear()

        const played = Array.from({ length: 6 }, () => jacrost.getAttackingAnimation())
        expect(new Set(played)).toEqual(new Set(attacks))
        for (const [index, animation] of played.entries()) expect(animation).toBe(attackVariantAt(index))
        expect(other.getAttackingAnimation()).toBe(attackVariantAt(0))
        for (const draw of draws) expect(draw).not.toHaveBeenCalled()
    })

    it("lands each attack once, on the impact frame of the strike the attack path chose", () => {
        const { scene } = createCreatureScene({ state: "fighting" })
        const jacrost = buildJacrost(scene)
        const target = buildJacrost(scene)
        jacrost.refreshStats()
        target.refreshStats()
        jacrost.setPosition(100, 90)
        target.setPosition(160, 90)
        jacrost.target = target
        Object.assign(jacrost, { anims: { get: () => null }, play: () => jacrost })

        let played = { key: "", impact: 0 }
        const onAnimationFrame = jacrost.onAnimationFrame.bind(jacrost)
        vi.spyOn(jacrost, "onAnimationFrame").mockImplementation((key, impact, ...rest) => {
            played = { key, impact }
            onAnimationFrame(key, impact, ...rest)
        })
        let frame = 0
        const landedOn: number[] = []
        vi.spyOn(jacrost, "landAttack").mockImplementation(() => void landedOn.push(frame))

        for (let attack = 0; attack < 4; attack++) {
            landedOn.length = 0
            jacrost.startAttack()
            const action = attackVariantAt(attack)
            expect(played.key).toContain(action)
            expect(played.impact).toBe(standardImpacts[action])
            for (frame = 1; frame <= referenceClip(action).frameCount; frame++) jacrost.emit("animationupdate", { key: played.key }, { index: frame })
            jacrost.emit("animationcomplete")
            expect(landedOn, `attack ${attack}`).toEqual([played.impact])
        }
    })

    it("shows the rig portrait while he plays his atlas", () => {
        expect(characterPortraitPath("jacrost")).toBe("portraits/jacrost-rig.webp")
        expect(existsSync(publicFile("portraits/jacrost-rig.webp"))).toBe(true)
    })
})

describe("Jacrost's rig skin", () => {
    it("draws the same kit (tunic with gold belt, open sleeves, spiky hair, shoes) in every view", () => {
        for (const view of ["front", "back", "side"] as const) {
            const prefix = view[0]
            const drawn = new Set(JACROST_SKIN.drawOrder[view])
            for (const part of ["torso", "skirt", "upperarm-l", "forearm-l", "upperarm-r", "forearm-r", "boot-l", "boot-r", "head", "hair"]) {
                expect(drawn.has(`${prefix}-${part}`), `${view} ${part}`).toBe(true)
            }
        }
    })

    it("throws the frost beam toward the target on the impact of his first strike only, in every view", () => {
        const clip = JACROST_SKIN.clips.find((entry) => entry.action === "attacking1")!
        for (const view of ["front", "back", "side"] as const) {
            const beam = JACROST_SKIN.parts.find((part) => part.view === view && part.effect === "beam")
            expect(beam, view).toBeDefined()
            expect(JACROST_SKIN.drawOrder[view]).toContain(beam!.id)
        }
        // Holds expanded into ticks, as the game plays them: the beam is on the impact tick only.
        const ticks = clip.frames.flatMap((frame) => Array.from({ length: frame.hold ?? 1 }, () => frame.pose))
        expect(ticks).toHaveLength(referenceClip("attacking1").frameCount)
        const impactTick = standardImpacts.attacking1 - 1
        for (const [tick, pose] of ticks.entries()) {
            const beam = JACROST_POSES[pose].effects?.beam ?? 0
            if (tick === impactTick) expect(beam, `tick ${tick + 1} (${pose})`).toBeGreaterThan(0)
            else expect(beam, `tick ${tick + 1} (${pose})`).toBe(0)
        }
        // The committed atlas plays another frame right after the impact one, in every direction.
        const atlas = jacrostAtlas()
        for (const direction of directions) {
            const frames = atlas.animations![`attacking1_${direction}`]
            expect(frames[impactTick + 1], direction).not.toBe(frames[impactTick])
        }
    })

    it("exports his portrait from the first idle pose in the front view", () => {
        const firstIdle = JACROST_SKIN.clips.find((clip) => clip.action === "idle")!.frames[0].pose
        expect(JACROST_SKIN.portrait?.pose ?? firstIdle).toBe(firstIdle)
    })
})
