import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import type { Creature } from "../../src/game/creature/Creature"
import { getJsonAtlasClipFrameRate, getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { FakeAnimationManager } from "../support/fakeAnimationManager"

const frame = (x: number) => ({ frame: { x, y: 0, w: 64, h: 64 } })

const atlas: JsonAtlasData = {
    frames: { a: frame(0), b: frame(64), c: frame(128) },
    animations: {
        idle_down: ["a", "a", "b", "b"],
        attacking1_down: ["a", "b", "c", "c"],
        attacking1_up: ["a", "b", "c", "c"],
        walking_left: ["a", "b"],
    },
    clips: {
        idle_down: { frameRate: 6, holds: [2, 2] },
        attacking1_down: { frameRate: 12, impactFrame: 3 },
        attacking1_up: { frameRate: 12, impactFrame: 3 },
    },
    meta: { framerate: 9 },
}

function host(anims: FakeAnimationManager, data: JsonAtlasData | undefined, name = "hero") {
    const impacts = new Map<string, number>()
    const creature = {
        name,
        scene: { anims, cache: { json: { get: () => data } } },
        setAttackAnimationImpactFrame: (action: string, impact: number) => impacts.set(action, impact),
        setVisualFeetRow: () => undefined,
    } as unknown as Creature
    return { creature, impacts }
}

describe("JSON atlas clips", () => {
    it("rejects missing atlas data and missing frames on the runtime animation path", () => {
        const visual = JsonAtlasCreatureVisualDefinition.monster("demonic", "idle_down_0")
        const anims = new FakeAnimationManager()
        expect(() => visual.createAnimations(host(anims, undefined, "demonic").creature)).toThrow(/Atlas animation metadata not found/)
        const invalid = { ...atlas, animations: { idle_down: ["unknown-frame"] } }
        expect(() => visual.createAnimations(host(anims, invalid, "demonic").creature)).toThrow(/unknown-frame/)
        expect(anims.createCalls).toBe(0)
    })
    it("plays each animation at its clip rate, then the atlas rate, then the fallback", () => {
        expect(getJsonAtlasClipFrameRate(atlas, "idle_down", 12)).toBe(6)
        expect(getJsonAtlasClipFrameRate(atlas, "walking_left", 12)).toBe(atlas.meta!.framerate)
        expect(getJsonAtlasClipFrameRate({ ...atlas, meta: undefined }, "walking_left", 12)).toBe(12)
    })

    it("reads one impact frame per attack action", () => {
        expect(Object.fromEntries(getJsonAtlasImpactFrames(atlas))).toEqual({ attacking1: 3 })
        expect(getJsonAtlasImpactFrames({ frames: atlas.frames, animations: atlas.animations }).size).toBe(0)
    })

    it("rejects impact frames that differ between directions or fall outside the animation", () => {
        const diverging: JsonAtlasData = { ...atlas, clips: { ...atlas.clips, attacking1_up: { impactFrame: 2 } } }
        const outside: JsonAtlasData = { ...atlas, clips: { attacking1_down: { impactFrame: 9 } } }

        expect(() => getJsonAtlasImpactFrames(diverging)).toThrow(/different impact frames per direction/)
        expect(() => getJsonAtlasImpactFrames(outside)).toThrow(/outside its/)
    })

    it("creates the shared animations with their own rates and sets the attack impact frames on the creature", () => {
        const anims = new FakeAnimationManager()
        const { creature, impacts } = host(anims, atlas)

        JsonAtlasCreatureVisualDefinition.character("hero").createAnimations(creature)

        expect(anims.get("hero-idle-down").frameRate).toBe(6)
        expect(anims.get("hero-idle-down").frames.map((entry) => entry.textureFrame)).toEqual(["a", "a", "b", "b"])
        expect(anims.get("hero-walking-left").frameRate).toBe(atlas.meta!.framerate)
        expect(Object.fromEntries(impacts)).toEqual({ attacking1: 3 })
    })

    it("still loads legacy atlases without clips", () => {
        const anims = new FakeAnimationManager()
        const legacy: JsonAtlasData = { frames: atlas.frames, animations: { idle_down: ["a", "b"] }, meta: { framerate: 12 } }
        const { creature, impacts } = host(anims, legacy, "legacy")

        JsonAtlasCreatureVisualDefinition.character("legacy").createAnimations(creature)

        expect(anims.get("legacy-idle-down").frameRate).toBe(12)
        expect(impacts.size).toBe(0)
    })

    it("loads versioned texture and atlas URLs so a deploy never serves a stale atlas", () => {
        const calls: string[][] = []
        const scene = {
            load: {
                atlas: (...args: string[]) => calls.push(["atlas", ...args]),
                json: (...args: string[]) => calls.push(["json", ...args]),
            },
        } as unknown as Phaser.Scene

        JsonAtlasCreatureVisualDefinition.character("hero", "idle_down_0").preload(scene)

        expect(calls[0][0]).toBe("atlas")
        expect(calls[0][2]).toMatch(/^spritesheets\/characters\/hero\.png\?v=/)
        expect(calls[0][3]).toMatch(/^spritesheets\/characters\/hero\.json\?v=/)
        expect(calls[1][2]).toBe(calls[0][3])
    })
})

describe("rig atlas pilots registration", () => {
    it("registers Dranho and Iago through the migration list (atlas by default, legacy on request; GRI-35 D2, GRI-36)", () => {
        const registry = readFileSync(join(process.cwd(), "src/game/creature/CharacterRegistry.ts"), "utf8")
        expect(registry).toMatch(/CharacterRegistry\.register\("dranho", Dranho, migratedCreatureVisual\("dranho"\)\)/)
        expect(registry).toMatch(/CharacterRegistry\.register\("iago", Iago, migratedCreatureVisual\("iago"\)\)/)
        expect(registry).not.toMatch(/SvgSpritesheetCreatureVisualDefinition\.character\("(dranho|iago)"\)/)
    })

    it("registers Mordred through the migration list instead of the bare LPC sheet (GRI-47)", () => {
        const registry = readFileSync(join(process.cwd(), "src/game/creature/CharacterRegistry.ts"), "utf8")
        expect(registry).toMatch(/CharacterRegistry\.register\("mordred", Rogue, rigAtlasVisualOrDefault\("mordred"\)\)/)
        expect(registry).not.toMatch(/CharacterRegistry\.register\("mordred", Rogue\)/)
    })

    it("registers Dracula through the migration list, falling back to his default LPC sheet without the entry (GRI-62)", () => {
        const registry = readFileSync(join(process.cwd(), "src/game/creature/CharacterRegistry.ts"), "utf8")
        expect(registry).toMatch(/CharacterRegistry\.register\("dracula", Dracula, rigAtlasVisualOrDefault\("dracula"\)\)/)
        expect(registry).not.toMatch(/CharacterRegistry\.register\("dracula", Dracula\)/)
    })

    it("registers Zombie and Demonic through the migration list", () => {
        const registry = readFileSync(join(process.cwd(), "src/game/creature/monsters/MonsterRegistry.ts"), "utf8")
        expect(registry).toMatch(/MonsterRegistry\.register\("zombie", Zombie, true, migratedCreatureVisual\("zombie"\)\)/)
        expect(registry).toMatch(/MonsterRegistry\.register\("demonic", Demonic, true, rigAtlasVisualOrDefault\("demonic"\)\)/)
    })
})
