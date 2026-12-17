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
import { Ragnaros } from "../../src/game/creature/classes/Ragnaros"
import { RAGNAROS_LAVA_RETALIATION_FX_DURATION_MS, RAGNAROS_LAVA_RETALIATION_RANGE } from "../../src/game/creature/classes/RagnarosLavaRetaliation"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { characterPortraitPath, legacyPortraitPath, rigAtlasMigration, rigAtlasPaths, rigPortraitPath } from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { migratedCreatureVisual } from "../../src/game/creature/visual/migratedCreatureVisual"
import { SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { SVG_SPRITESHEET_ANIMATIONS, SVG_SPRITESHEET_IMPACT_FRAMES } from "../../src/game/creature/visual/SvgSpritesheetLayout"
import { createCombatArena } from "../support/combatArena"
import { committedAtlasJson } from "../support/creatureWorld"
import { permissive } from "../support/phaserRuntimeStub"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"

// GRI-71: Ragnaros in combat with his rig atlas and with ragnaros.svg (the debug menu's legacy visual).

const attacks = ["attacking1", "attacking2"] as const
const registered = CreatureVisualRegistry.get("ragnaros")!

afterEach(() => {
    CreatureVisualRegistry.register("ragnaros", registered)
    vi.restoreAllMocks()
})

function useVisual(legacy: boolean) {
    CreatureVisualRegistry.register("ragnaros", migratedCreatureVisual("ragnaros", new Set(legacy ? ["ragnaros"] : [])))
}

/** Every function of the gameplay RNG, spied: none may run for the visual choice. */
function spyGameplayRng() {
    const rnd = (phaser as unknown as { Math: { RND: Record<string, unknown> } }).Math.RND
    return Object.keys(rnd)
        .filter((key) => typeof rnd[key] === "function")
        .map((key) => vi.spyOn(rnd as Record<string, (...args: unknown[]) => unknown>, key))
}

describe("Ragnaros on the rig atlas (GRI-71)", () => {
    it("is registered with the atlas written next to ragnaros.svg, which stays for the reversal", () => {
        const visual = CreatureVisualRegistry.get("ragnaros")
        expect(visual).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(visual?.textureKey).toBe("ragnaros")
        const paths = rigAtlasPaths(rigAtlasMigration("ragnaros")!)
        expect(paths).toEqual({
            texturePath: "spritesheets/characters/ragnaros.png",
            atlasPath: "spritesheets/characters/ragnaros.json",
            legacyPath: "spritesheets/characters/ragnaros.svg",
        })
        for (const path of [paths.texturePath, paths.atlasPath, paths.legacyPath, rigPortraitPath("ragnaros"), legacyPortraitPath("ragnaros")]) {
            expect(existsSync(join(process.cwd(), "public/assets", path)), path).toBe(true)
        }
    })

    it.each([false, true])("legacy %s: alternates the two strikes per unit without drawing from the gameplay RNG", (legacy) => {
        useVisual(legacy)
        const arena = createCombatArena()
        const ragnaros = arena.addPlayer(CharacterRegistry.create("ragnaros", arena.scene, "ragnaros-a")) as Ragnaros
        const other = arena.addPlayer(CharacterRegistry.create("ragnaros", arena.scene, "ragnaros-b")) as Ragnaros
        const draws = spyGameplayRng()

        const played = Array.from({ length: 6 }, () => ragnaros.getAttackingAnimation())
        played.forEach((animation, index) => expect(animation).toBe(attackVariantAt(index)))
        expect(new Set(played)).toEqual(new Set(attacks))
        expect(other.getAttackingAnimation()).toBe(attackVariantAt(0))
        for (const draw of draws) expect(draw).not.toHaveBeenCalled()
    })

    it.each([false, true])("legacy %s: each strike lands once, on the impact frame of its visual; repeated units add no animation", (legacy) => {
        useVisual(legacy)
        const arena = createCombatArena()
        const { scene } = arena
        const ragnaros = arena.addPlayer(CharacterRegistry.create("ragnaros", scene, "ragnaros"), 0, 0) as Ragnaros
        const anims = scene.anims as unknown as FakeAnimationManager
        const created = anims.createCalls
        arena.addPlayer(CharacterRegistry.create("ragnaros", scene, "second-ragnaros"), 200, 0)
        expect(anims.createCalls).toBe(created)

        const target = arena.addEnemy(MonsterRegistry.create("skeleton", scene), 40, 0)
        ragnaros.target = target
        const impacts = legacy ? new Map(Object.entries(SVG_SPRITESHEET_IMPACT_FRAMES)) : getJsonAtlasImpactFrames(committedAtlasJson("ragnaros-atlas-data") as JsonAtlasData)
        let frame = 0
        const landed: number[] = []
        const landAttack = ragnaros.landAttack.bind(ragnaros)
        vi.spyOn(ragnaros, "landAttack").mockImplementation(() => {
            landed.push(frame)
            landAttack()
        })

        for (const [attack, action] of ["attacking1", "attacking2", "attacking1"].entries()) {
            landed.length = 0
            ragnaros.attacking = false
            ragnaros.startAttack()
            const key = arena.lastPlay(ragnaros)!
            expect(key, `attack ${attack}`).toBe(`ragnaros-${action}-${ragnaros.facing}`)
            const impact = impacts.get(action)!
            expect(ragnaros.getAttackAnimationImpactFrame(action)).toBe(impact)
            const frames = anims.get(key).frames.length
            if (legacy) expect(frames).toBe(SVG_SPRITESHEET_ANIMATIONS.find((animation) => animation.key === action)!.usedFramesPerRow)
            for (frame = 1; frame <= frames; frame++) ragnaros.emit("animationupdate", { key }, { index: frame })
            ragnaros.emit("animationcomplete", { key })
            expect(landed, `attack ${attack} lands once on its impact`).toEqual([impact])
        }
    })

    it.each([false, true])("legacy %s: Lava Retaliation erupts at the attacker and burns the enemies in front of him, never those behind", (legacy) => {
        useVisual(legacy)
        const arena = createCombatArena()
        const { scene } = arena
        // The retaliation cooldown runs on combat time, as in the game.
        Object.assign(scene, { combatClock: new CombatClock() })
        const ragnaros = arena.addPlayer(CharacterRegistry.create("ragnaros", scene, "ragnaros"), 0, 0) as Ragnaros
        const attacker = arena.addEnemy(MonsterRegistry.create("skeleton", scene), RAGNAROS_LAVA_RETALIATION_RANGE / 2, 0)
        const behind = arena.addEnemy(MonsterRegistry.create("skeleton", scene), -RAGNAROS_LAVA_RETALIATION_RANGE / 2, 0)
        const casts: unknown[] = []
        ragnaros.on("cast", () => casts.push(ragnaros.target))
        const before = { attacker: attacker.health, behind: behind.health }

        ragnaros.takeDamage(attacker.attackDamage, attacker, "physical")

        expect(casts).toEqual([attacker])
        expect(attacker.health).toBeLessThan(before.attacker)
        expect(behind.health).toBe(before.behind)
    })

    it.each([false, true])("legacy %s: the lava cone is drawn from his chest toward the attacker, as the tween draws it", (legacy) => {
        useVisual(legacy)
        const arena = createCombatArena()
        const { scene } = arena
        Object.assign(scene, { combatClock: new CombatClock() })
        const ragnaros = arena.addPlayer(CharacterRegistry.create("ragnaros", scene, "ragnaros"), 100, 100) as Ragnaros
        // A diagonal attacker: a shifted or turned cone cannot point at it by chance.
        const attacker = arena.addEnemy(MonsterRegistry.create("skeleton", scene), 100 + RAGNAROS_LAVA_RETALIATION_RANGE * 0.35, 100 + RAGNAROS_LAVA_RETALIATION_RANGE * 0.25)

        // What the cone graphic is asked to draw (the FX graphics created from now on), and its tween.
        type Point = { x: number; y: number }
        const drawings: { moveTo: Point[]; lineTo: Point[] }[] = []
        const graphics = () => {
            const drawing = { moveTo: [] as Point[], lineTo: [] as Point[] }
            drawings.push(drawing)
            const graphic: Record<string, unknown> = permissive({
                setDepth: () => graphic,
                setBlendMode: () => graphic,
                clear: () => {
                    drawing.moveTo.length = 0
                    drawing.lineTo.length = 0
                    return graphic
                },
                moveTo: (x: number, y: number) => (drawing.moveTo.push({ x, y }), graphic),
                lineTo: (x: number, y: number) => (drawing.lineTo.push({ x, y }), graphic),
            })
            return graphic
        }
        const counters: { duration?: number; onUpdate?: (tween: { getValue(): number }) => void }[] = []
        Object.assign(scene, {
            add: permissive({ graphics }),
            tweens: permissive({ addCounter: (config: (typeof counters)[number]) => (counters.push(config), permissive({ stop() {} })) }),
        })

        // The runtime stub has no easing table: Phaser's cubic ease-out, which the cone frames use.
        const math = (phaser as unknown as { Math: Record<string, unknown> }).Math
        math.Easing ??= { Cubic: { Out: (value: number) => 1 - (1 - value) ** 3 } }

        ragnaros.takeDamage(attacker.attackDamage, attacker, "physical")
        // The eruption's tween (other counters, such as damage numbers, may run too).
        const eruptions = counters.filter((config) => config.duration === RAGNAROS_LAVA_RETALIATION_FX_DURATION_MS)
        expect(eruptions).toHaveLength(1)
        for (const progress of [0.25, 0.6, 1]) {
            for (const drawing of drawings) drawing.moveTo.length = drawing.lineTo.length = 0
            eruptions[0].onUpdate!({ getValue: () => progress })
            const drawn = drawings.filter((drawing) => drawing.moveTo.length > 0)
            expect(drawn).toHaveLength(1)
            const [cone] = drawn
            const [origin] = cone.moveTo
            // From the lava origin of the class, inside his frame above the feet (origin 0.5, 0.75 of 64x64).
            expect(origin).toEqual((ragnaros as unknown as { getLavaOrigin(): Point }).getLavaOrigin())
            expect(Math.abs(origin.x - ragnaros.x)).toBeLessThanOrEqual(ragnaros.width / 2)
            expect(origin.y).toBeLessThan(ragnaros.y)
            expect(origin.y).toBeGreaterThanOrEqual(ragnaros.y - ragnaros.height * ragnaros.originY)
            // Toward the attacker: the drawn outline's center lies in the attacker's direction.
            const center = cone.lineTo.reduce((sum, point) => ({ x: sum.x + point.x / cone.lineTo.length, y: sum.y + point.y / cone.lineTo.length }), { x: 0, y: 0 })
            const heading = Math.atan2(center.y - origin.y, center.x - origin.x)
            const expected = Math.atan2(attacker.y - origin.y, attacker.x - origin.x)
            const off = Math.abs(Math.atan2(Math.sin(heading - expected), Math.cos(heading - expected)))
            expect(off, `progress ${progress}`).toBeLessThan(Math.PI / 12)
        }
    })

    it("shows the rig portrait with the atlas and the old portrait with the legacy visual", () => {
        expect(characterPortraitPath("ragnaros", new Set())).toBe("portraits/ragnaros-rig.webp")
        expect(characterPortraitPath("ragnaros", new Set(["ragnaros"]))).toBe("portraits/ragnaros.webp")
    })
})

describe("Ragnaros back on ragnaros.svg (GRI-71)", () => {
    it("plays the legacy SVG rows under the same keys", () => {
        const legacy = migratedCreatureVisual("ragnaros", new Set(["ragnaros"]))
        expect(legacy).toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(legacy.textureKey).toBe("ragnaros")
    })

    it("a saved Ragnaros comes back identical with either visual: saves never store the visual", () => {
        const arena = createCombatArena({ state: "idle" })
        const withAtlas = CharacterRegistry.create("ragnaros", arena.scene, "ragnaros-saved")
        withAtlas.levelUpTo(2)
        const dto = withAtlas.getDto()

        useVisual(true)
        const reloaded = createCombatArena({ state: "idle" })
        const withLegacy = CharacterRegistry.create("ragnaros", reloaded.scene, dto.id)
        withLegacy.loadFromDto(dto)
        expect(withLegacy.getDto()).toEqual(dto)
    })
})
