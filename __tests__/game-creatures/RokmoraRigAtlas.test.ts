import { afterEach, describe, expect, it, vi } from "vitest"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

// GRI-70: Rokmora, a character migrated from a standard SVG sheet, plays its rig atlas in combat.
// The atlas keeps the SVG timing and the whole kit (staff, beard, trousers) in every frame, the
// Archer stars still leave from Rokmora's constellation after the atlas impact and hurt the target,
// and the legacy choice plays the SVG sheet and portrait again. Real creatures on the Phaser runtime stub.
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
 * Atlas fixture with the real migration functions: Rokmora's entry is put in the real
 * `RIG_ATLAS_MIGRATIONS` when it is missing (reverted for good), before any registry reads it, so every
 * lookup (`rigAtlasMigration`, `creatureVisualChoice`, `characterPortraitPath`) stays the real one and
 * this suite keeps testing the atlas whatever the catalog says. Only the saved legacy choice varies,
 * passed explicitly. The reversal itself is `RokmoraRigAtlasReverted.test.ts`.
 */
vi.mock("../../src/game/creature/visual/CreatureVisualMigration", async (importOriginal) => {
    const actual = await importOriginal<typeof import("../../src/game/creature/visual/CreatureVisualMigration")>()
    const list = actual.RIG_ATLAS_MIGRATIONS as RigAtlasMigration[]
    if (!list.some((migration) => migration.name === "rokmora")) list.push({ name: "rokmora", kind: "character", legacy: "svg" })
    return actual
})

import { Game } from "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import type { Rokmora } from "../../src/game/creature/classes/Rokmora"
import { ROKMORA_ARCHER_STAR_DELAY_MS } from "../../src/game/creature/classes/RokmoraConstellations"
import type { Creature } from "../../src/game/creature/Creature"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { characterPortraitPath, rigAtlasMigration, rigAtlasPaths, type RigAtlasMigration } from "../../src/game/creature/visual/CreatureVisualMigration"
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
    launchArcherStarProjectile(target: Creature, x: number, y: number, size: number): void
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

    it("draws one gameplay roll per attack and plays the drawn variant, the same with either visual (switching visuals never shifts loot)", () => {
        const math = (globalThis as unknown as { Phaser: { Math: Record<string, unknown> } }).Phaser.Math
        const generator = math.RND
        // A known sequence from the shared generator (not alternating, so a fixed or alternating choice fails).
        const rolls = [2, 2, 1, 2, 1, 1]
        const drawsWith = (legacy: ReadonlySet<string>) => {
            const registered = CreatureVisualRegistry.get("rokmora")!
            CreatureVisualRegistry.register("rokmora", migratedCreatureVisual("rokmora", legacy))
            const used: { method: string; choices: unknown }[] = []
            let next = 0
            const draw = (method: string, choices: unknown) => {
                used.push({ method, choices })
                return rolls[next++ % rolls.length]
            }
            math.RND = new Proxy({}, { get: (_target, key) => (choices: unknown) => draw(String(key), choices) })
            try {
                const { scene } = createCreatureScene()
                const rokmora = CharacterRegistry.create("rokmora", scene, "rokmora-rolls")
                // Only the attack choice draws from here on.
                used.length = 0
                next = 0
                const variants = rolls.map(() => rokmora.getAttackingAnimation())
                return { used, variants }
            } finally {
                math.RND = generator
                CreatureVisualRegistry.register("rokmora", registered)
            }
        }

        for (const legacy of [new Set<string>(), new Set(["rokmora"])]) {
            const { used, variants } = drawsWith(legacy)
            // One weighted draw between the two strikes per attack, and the variant follows each roll.
            expect(used).toEqual(rolls.map(() => ({ method: "weightedPick", choices: [1, 2] })))
            expect(variants).toEqual(rolls.map((roll) => `attacking${roll}`))
        }
        expect(drawsWith(new Set(["rokmora"]))).toEqual(drawsWith(new Set()))
    })

    it.each(["attacking1", "attacking2"] as const)("on the atlas impact frame of %s, an Archer star joins the constellation, leaves from it and hurts the target", (action) => {
        const arena = createCombatArena()
        const enemy = arena.addEnemy(MonsterRegistry.create("zombie", arena.scene), 40, 0)
        const rokmora = arena.addPlayer(CharacterRegistry.create("rokmora", arena.scene, "rokmora-atk") as Rokmora, 0, 0)
        rokmora.target = enemy
        vi.spyOn(rokmora, "getAttackingAnimation").mockReturnValue(action)
        const access = rokmora as unknown as StarAccess
        const fire = vi.spyOn(access, "fireStarArrow")
        const launch = vi.spyOn(access, "launchArcherStarProjectile")
        const hurt = vi.spyOn(enemy, "takeDamage")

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
        const star = access.orbitingArcherStars.at(-1)!
        expect(star).toBeDefined()
        expect(launch).not.toHaveBeenCalled()
        hurt.mockClear()

        // After the star's delay it leaves from its place in the constellation around Rokmora.
        const from = access.getConstellationStarPosition(star)
        arena.frame(ROKMORA_ARCHER_STAR_DELAY_MS)
        expect(launch).toHaveBeenCalledTimes(1)
        const [target, x, y] = launch.mock.calls[0]
        expect(target).toBe(enemy)
        expect(x).toBeCloseTo(from.x)
        expect(y).toBeCloseTo(from.y)
        expect(Math.abs(x - rokmora.x)).toBeLessThanOrEqual(star.radiusX)
        expect(access.orbitingArcherStars).not.toContain(star)

        // The star's hitbox meets the target: radiant damage from Rokmora's ability, with its damage feedback.
        const overlap = arena.overlaps.find((candidate) => (candidate.group as unknown) === enemy && !candidate.destroyed)!
        expect(overlap).toBeDefined()
        const healthBefore = enemy.health
        overlap.callback(overlap.projectile, enemy)
        expect(hurt).toHaveBeenCalledTimes(1)
        const [damage, source, type, crit, emit, ability] = hurt.mock.calls[0]
        expect(damage).toBeGreaterThan(0)
        expect(source).toBe(rokmora)
        expect(type).toBe("holy")
        expect(crit).toBe(false)
        expect(emit).toBe(true)
        expect(ability).toBe(rokmora.abilityName)
        expect(enemy.health).toBeLessThan(healthBefore)
        // One hit per star: the overlap is gone once it landed.
        expect(overlap.destroyed).toBe(true)
    })
})
