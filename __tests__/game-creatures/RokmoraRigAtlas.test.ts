import { afterEach, describe, expect, it, vi } from "vitest"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

// GRI-70: Rokmora, a character migrated from a standard SVG sheet, plays its rig atlas in combat.
// The atlas keeps the SVG timing and the whole kit (staff, beard, trousers) in every frame, the
// Archer stars still leave from Rokmora on the atlas impact, and the legacy choice plays the SVG
// sheet and portrait again. Real creatures on the Phaser runtime stub.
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

/**
 * Rokmora on its atlas through an explicit migration list, whatever the real list says: removing its
 * entry to revert it for good leaves this configuration tested. Every lookup goes through it.
 */
vi.mock("../../src/game/creature/visual/CreatureVisualMigration", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../../src/game/creature/visual/CreatureVisualMigration")>()
    const rokmora = { name: "rokmora", kind: "character", legacy: "svg" } as const
    const list = [...actual.RIG_ATLAS_MIGRATIONS.filter((migration) => migration.name !== "rokmora"), rokmora]
    const rigAtlasMigration = (name: string) => list.find((migration) => migration.name === name)
    return {
        ...actual,
        RIG_ATLAS_MIGRATIONS: list,
        rigAtlasMigration,
        loadLegacyCreatureVisuals: () => new Set<string>(),
        pageLegacyCreatureVisuals: () => new Set<string>(),
        creatureVisualChoice: (name: string, legacy: ReadonlySet<string> = new Set()) => {
            if (!rigAtlasMigration(name)) throw new Error(`"${name}" is not a creature migrated to a rig atlas`)
            return legacy.has(name) ? "legacy" : "atlas"
        },
        characterPortraitPath: (name: string, legacy: ReadonlySet<string> = new Set()) => {
            const migration = rigAtlasMigration(name)
            if (migration?.kind === "character" && !legacy.has(name)) return actual.rigPortraitPath(name)
            return actual.legacyPortraitPath(name)
        },
    }
})

import { Game } from "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import type { Rokmora } from "../../src/game/creature/classes/Rokmora"
import type { Creature } from "../../src/game/creature/Creature"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { characterPortraitPath, rigAtlasMigration, rigAtlasPaths } from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { migratedCreatureVisual, RIG_ATLAS_INITIAL_FRAME } from "../../src/game/creature/visual/migratedCreatureVisual"
import { SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { SVG_SPRITESHEET_ANIMATIONS, SVG_SPRITESHEET_IMPACT_FRAMES } from "../../src/game/creature/visual/SvgSpritesheetLayout"
import { ROKMORA_CLIPS, ROKMORA_KIT_PARTS, ROKMORA_POSES, ROKMORA_RIG, ROKMORA_SKIN } from "../../assets-src/creatures/rokmora/rokmora.skin"
import { visibleParts } from "../../scripts/creature-rig/compose"
import { expandClip } from "../../scripts/creature-rig/clips"
import { createCombatArena } from "../support/combatArena"
import { createCreatureScene } from "../support/creatureWorld"

void Game

const publicFile = (path: string) => join(process.cwd(), "public/assets", path)
const migration = () => rigAtlasMigration("rokmora")!

function atlas(): JsonAtlasData {
    return JSON.parse(readFileSync(publicFile(rigAtlasPaths(migration()).atlasPath), "utf8")) as JsonAtlasData
}

/** Every file a visual asks the loader for (atlas, spritesheet, JSON...), without cache-busting queries. */
function preloadedPaths(visual: { preload(scene: Phaser.Scene): void }): string[] {
    const paths: string[] = []
    const record = (_key: string, ...files: unknown[]) => paths.push(...files.filter((file): file is string => typeof file === "string").map((file) => file.split("?")[0]))
    visual.preload({ load: { atlas: record, spritesheet: record, json: record, svg: record, image: record } } as unknown as Phaser.Scene)
    return paths
}

type StarAccess = {
    orbitingArcherStars: { angle: number; radiusX: number; radiusY: number; size: number }[]
    getConstellationStarPosition(star: StarAccess["orbitingArcherStars"][number]): { x: number; y: number }
    fireStarArrow(target: Creature): void
}

afterEach(() => vi.restoreAllMocks())

describe("Rokmora plays its rig atlas (GRI-70)", () => {
    it("is registered with the character atlas next to rokmora.svg, under its own texture key", () => {
        const visual = CreatureVisualRegistry.get("rokmora")
        expect(visual).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(visual?.textureKey).toBe("rokmora")
        expect(visual?.initialFrame).toBe(RIG_ATLAS_INITIAL_FRAME)

        const paths = rigAtlasPaths(migration())
        expect(paths).toEqual({
            texturePath: "spritesheets/characters/rokmora.png",
            atlasPath: "spritesheets/characters/rokmora.json",
            legacyPath: "spritesheets/characters/rokmora.svg",
        })
        expect(new Set(preloadedPaths(visual!))).toEqual(new Set([paths.texturePath, paths.atlasPath]))
        // The SVG sheet stays in public/ for the reversal.
        expect(existsSync(publicFile(paths.legacyPath))).toBe(true)
    })

    it("the legacy choice plays the SVG sheet again under the same key", () => {
        const legacy = migratedCreatureVisual("rokmora", new Set(["rokmora"]))
        expect(legacy).toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(legacy.textureKey).toBe("rokmora")
        expect(new Set(preloadedPaths(legacy))).toEqual(new Set([rigAtlasPaths(migration()).legacyPath]))
    })

    it("the avatar follows the same choice: rig portrait with the atlas, the old portrait with the SVG sheet", () => {
        expect(characterPortraitPath("rokmora", new Set())).toBe("portraits/rokmora-rig.webp")
        expect(characterPortraitPath("rokmora", new Set(["rokmora"]))).toBe("portraits/rokmora.webp")
        expect(existsSync(publicFile("portraits/rokmora-rig.webp"))).toBe(true)
        expect(existsSync(publicFile("portraits/rokmora.webp"))).toBe(true)
    })
})

describe("Rokmora atlas keeps the SVG sheet's timing (GRI-70)", () => {
    it.each(["attacking1", "attacking2"] as const)("%s has the frame count and impact frame of rokmora.svg", (action) => {
        const legacy = SVG_SPRITESHEET_ANIMATIONS.find((animation) => animation.key === action)!
        const expanded = expandClip(ROKMORA_CLIPS.find((clip) => clip.action === action)!)
        expect(expanded.sequence).toHaveLength(legacy.usedFramesPerRow)
        expect(expanded.impactFrame).toBe(SVG_SPRITESHEET_IMPACT_FRAMES[action])

        // The committed atlas plays the same thing in every direction.
        const data = atlas()
        expect(getJsonAtlasImpactFrames(data).get(action)).toBe(SVG_SPRITESHEET_IMPACT_FRAMES[action])
        for (const direction of ["up", "left", "down", "right"]) expect(data.animations[`${action}_${direction}`]).toHaveLength(legacy.usedFramesPerRow)
    })
})

describe("Rokmora keeps the whole kit in every frame (GRI-70)", () => {
    const views = ["front", "back", "side"] as const
    const prefix = { front: "f", back: "b", side: "s" } as const

    it.each(ROKMORA_CLIPS.map((clip) => [clip.action, clip] as const))("%s draws the staff, the beard and the trousers in every frame and view", (_action, clip) => {
        for (const frame of clip.frames) {
            const pose = ROKMORA_POSES[frame.pose]
            for (const view of views) {
                const drawn = new Set(visibleParts(ROKMORA_RIG, ROKMORA_SKIN, pose, view).map(({ part }) => part.id))
                for (const slot of ROKMORA_KIT_PARTS) expect(drawn.has(`${prefix[view]}-${slot}`), `${frame.pose} ${view} ${slot}`).toBe(true)
            }
        }
    })
})

describe("Rokmora in combat on the atlas (GRI-70)", () => {
    it("repeated Rokmoras share one texture and one set of animation definitions", () => {
        const { scene, anims } = createCreatureScene()
        CharacterRegistry.create("rokmora", scene, "rokmora-1")
        const created = anims.createCalls
        const shared = [...anims.animations.keys()]
        CharacterRegistry.create("rokmora", scene, "rokmora-2")
        CharacterRegistry.create("rokmora", scene, "rokmora-3")
        expect(anims.createCalls).toBe(created)
        expect([...anims.animations.keys()]).toEqual(shared)
        for (const animation of anims.animations.values()) {
            if (String(animation.key).startsWith("rokmora-")) expect(new Set(animation.frames.map((frame) => frame.textureKey))).toEqual(new Set(["rokmora"]))
        }
    })

    it("picks its attack variant without the gameplay generator, alternating per unit, with either visual", () => {
        const { scene } = createCreatureScene()
        const math = (globalThis as unknown as { Phaser: { Math: Record<string, unknown> } }).Phaser.Math
        const generator = math.RND
        const used: string[] = []
        // Any draw from the shared generator (loot, items, crits...) would shift every later roll of the run.
        math.RND = new Proxy({}, { get: (_target, key) => () => used.push(String(key)) })
        try {
            const first = CharacterRegistry.create("rokmora", scene, "rokmora-a")
            const second = CharacterRegistry.create("rokmora", scene, "rokmora-b")
            const drawn = Array.from({ length: 4 }, () => first.getAttackingAnimation())
            expect(drawn).toEqual(["attacking1", "attacking2", "attacking1", "attacking2"])
            expect(second.getAttackingAnimation()).toBe("attacking1")
            expect(used).toEqual([])
        } finally {
            math.RND = generator
        }
    })

    it.each(["attacking1", "attacking2"] as const)("the Archer star leaves from Rokmora on the atlas impact frame of %s", (action) => {
        const arena = createCombatArena()
        const enemy = arena.addEnemy(MonsterRegistry.create("zombie", arena.scene), 40, 0)
        const rokmora = arena.addPlayer(CharacterRegistry.create("rokmora", arena.scene, "rokmora-atk") as Rokmora, 0, 0)
        rokmora.target = enemy
        vi.spyOn(rokmora, "getAttackingAnimation").mockReturnValue(action)
        const access = rokmora as unknown as StarAccess
        const fire = vi.spyOn(access, "fireStarArrow")

        rokmora.startAttack()
        const key = arena.lastPlay(rokmora)!
        expect(key).toContain(`rokmora-${action}-`)
        const impact = getJsonAtlasImpactFrames(atlas()).get(action)!
        const frames = (arena.scene.anims as unknown as { get(key: string): { frames: unknown[] } }).get(key).frames.length
        for (let index = 1; index <= frames; index++) {
            rokmora.emit("animationupdate", { key }, { index })
            expect(fire, `frame ${index}`).toHaveBeenCalledTimes(index < impact ? 0 : 1)
        }
        rokmora.emit("animationcomplete", { key })
        expect(fire).toHaveBeenCalledWith(enemy)

        // The new star orbits Rokmora: moving Rokmora moves its launch point by the same amount.
        const star = access.orbitingArcherStars.at(-1)!
        const before = access.getConstellationStarPosition(star)
        rokmora.setPosition(rokmora.x + 120, rokmora.y + 45)
        const after = access.getConstellationStarPosition(star)
        expect(after.x - before.x).toBeCloseTo(120)
        expect(after.y - before.y).toBeCloseTo(45)
    })
})
