import { afterEach, describe, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"

// GRI-61: Reno, the first character migrated from an LPC sheet, built for real on the Phaser runtime
// stub. With the atlas he alternates the standard attacks like the other creatures; with the legacy
// visual he plays the single punch his class always played, from the same contract module.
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

/** Shards Reno builds: where they were built, whether they were fired, and the big shot's changes. */
interface ShardRecord {
    x: number
    y: number
    scale: number
    bigHit: boolean
    fire: ReturnType<typeof vi.fn>
}
const shards = vi.hoisted(() => [] as ShardRecord[])

vi.mock("../../src/game/objects/Projectile/IceShard", () => ({
    IceShard: class {
        damageType = "cold"
        destroyOnWallHit = true
        speed: number
        width = 64
        height = 64
        record: ShardRecord
        owner: { x: number; y: number }
        constructor(_scene: unknown, x: number, y: number, owner: { x: number; y: number }, speed: number) {
            this.owner = owner
            this.speed = speed
            this.record = { x, y, scale: 0.15, bigHit: false, fire: vi.fn() }
            shards.push(this.record)
        }
        get scale() {
            return this.record.scale
        }
        setScale(scale: number) {
            this.record.scale = scale
            return this
        }
        setSize() {
            return this
        }
        set onHit(_handler: unknown) {
            this.record.bigHit = true
        }
        /** Like `Projectile.fire`: without a start point, it launches from the owner's position. */
        fire(target: unknown, startX?: number, startY?: number) {
            this.record.fire(target)
            this.record.x = startX ?? this.owner.x
            this.record.y = startY ?? this.owner.y
        }
    },
}))

import { Game } from "../../src/game/scenes/Game"
import type { Character } from "../../src/game/creature/character/Character"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { characterPortraitPath, legacyPortraitPath, rigAtlasMigration, rigAtlasPaths, rigPortraitPath } from "../../src/game/creature/visual/CreatureVisualMigration"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { LEGACY_CLASS_ATTACK_ACTION, RENO_LEGACY_ATTACK } from "../../src/game/creature/visual/LegacyClassAttacks"
import { RENO_SHOT_RELEASE, type RenoShot } from "../../src/game/creature/visual/RenoBowShot"
import type { Reno } from "../../src/game/creature/classes/Reno"
import { LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { migratedCreatureVisual } from "../../src/game/creature/visual/migratedCreatureVisual"
import { SpritesheetCreatureVisualDefinition, SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { createCreatureScene } from "../support/creatureWorld"

void Game

const directions = ["up", "left", "down", "right"] as const
const registered = CreatureVisualRegistry.get("reno")!

function renoAtlas(): JsonAtlasData {
    return JSON.parse(readFileSync(join(process.cwd(), "public/assets", rigAtlasPaths(rigAtlasMigration("reno")!).atlasPath), "utf8")) as JsonAtlasData
}

function attacksPicked(reno: Character, draws = 200): Set<string> {
    const picked = new Set<string>()
    for (let draw = 0; draw < draws; draw++) picked.add(reno.getAttackingAnimation())
    return picked
}

afterEach(() => {
    CreatureVisualRegistry.register("reno", registered)
    vi.restoreAllMocks()
})

describe("Reno on the rig atlas (GRI-61)", () => {
    it("is registered with the atlas written next to his legacy LPC sheet, which stays for the reversal", () => {
        expect(registered).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        const paths = rigAtlasPaths(rigAtlasMigration("reno")!)
        expect(paths.texturePath).toBe("spritesheets/characters/reno-rig.png")
        expect(paths.legacyPath).toBe("spritesheets/characters/reno.png")
    })

    it("alternates the two bow shots of his atlas without drawing from the gameplay RNG, both landing on the impact frame the atlas declares", () => {
        const { scene, anims } = createCreatureScene()
        const reno = CharacterRegistry.create("reno", scene, "reno-atlas") as Character
        const impacts = getJsonAtlasImpactFrames(renoAtlas())
        const rng = vi.spyOn(phaser.runtime.Math.RND, "weightedPick")

        const picked = Array.from({ length: 6 }, () => reno.getAttackingAnimation())
        expect(picked).toEqual(["attacking1", "attacking2", "attacking1", "attacking2", "attacking1", "attacking2"])
        // Switching the visual never shifts the run's draws (loot, encounters): no gameplay draw here.
        expect(rng).not.toHaveBeenCalled()
        for (const action of ["attacking1", "attacking2"] as const) {
            expect(reno.getAttackAnimationImpactFrame(action)).toBe(impacts.get(action))
            for (const direction of directions) expect(anims.exists(creatureAnimationKey("reno", action, direction))).toBe(true)
        }
        // The legacy single attack is never created with the atlas.
        expect(anims.exists(creatureAnimationKey("reno", LEGACY_CLASS_ATTACK_ACTION, "down"))).toBe(false)
    })

    it("repeated units add no animation or texture", () => {
        const { scene, anims } = createCreatureScene()
        CharacterRegistry.create("reno", scene, "reno-1")
        const created = anims.createCalls
        for (let copy = 0; copy < 4; copy++) CharacterRegistry.create("reno", scene, `reno-copy-${copy}`)
        expect(anims.createCalls).toBe(created)
        expect(CreatureVisualRegistry.get("reno")?.textureKey).toBe("reno")
    })

    it("his attack lands once, on the impact frame of the shot the game's attack path chose", () => {
        const { scene } = createCreatureScene()
        const reno = CharacterRegistry.create("reno", scene, "reno-shot") as Character
        const landed = vi.spyOn(reno, "landAttack").mockImplementation(() => undefined)
        const listened = vi.spyOn(reno, "onAnimationFrame")
        Object.assign(reno, { anims: { get: () => null }, play: () => reno, target: { active: true }, facing: "down", updateFacingDirection: () => undefined })

        for (const action of ["attacking1", "attacking2"] as const) {
            landed.mockClear()
            listened.mockClear()
            reno.attacking = false
            reno.startAttack()

            const key = creatureAnimationKey("reno", action, "down")
            const impact = reno.getAttackAnimationImpactFrame(action)
            expect(listened).toHaveBeenCalledTimes(1)
            expect(listened.mock.calls[0][0]).toBe(key)
            expect(listened.mock.calls[0][1]).toBe(impact)
            const frameCount = scene.anims.get(key).frames.length
            expect(impact).toBeGreaterThan(1)
            for (let index = 1; index <= frameCount; index++) {
                reno.emit("animationupdate", { key }, { index })
                expect(landed.mock.calls.length, `${action} frame ${index}`).toBe(index < impact ? 0 : 1)
            }
            reno.emit("animationcomplete")
            expect(reno.attacking).toBe(false)
        }
    })

    it("Frozen Fingers: the real landAttack launches one shard per attack from the bow's release point (position after fire), the fifth one big", () => {
        const { scene } = createCreatureScene()
        const reno = CharacterRegistry.create("reno", scene, "reno-frozen") as Reno
        const target = { active: true }
        Object.assign(reno, { target, x: 300, y: 400, active: true, glowTemporarily: () => undefined })
        shards.length = 0

        const facings = ["left", "right", "down", "up", "left"] as const
        for (const [index, facing] of facings.entries()) {
            reno.facing = facing
            const shot = reno.getAttackingAnimation() as RenoShot
            reno.landAttack()
            const shard = shards[index]
            const offset = RENO_SHOT_RELEASE[shot][facing]
            expect(shard.x, `${shot} ${facing}`).toBeCloseTo(300 + offset.x * reno.scaleX, 6)
            expect(shard.y, `${shot} ${facing}`).toBeCloseTo(400 + offset.y * reno.scaleY, 6)
            expect(shard.fire).toHaveBeenCalledWith(target)
        }
        expect(shards).toHaveLength(facings.length)
        // The fifth attack is the big shot: a larger shard with its own hit.
        expect(shards[4].scale).toBeGreaterThan(shards[0].scale)
        expect(shards.slice(0, 4).every((shard) => !shard.bigHit)).toBe(true)
        expect(shards[4].bigHit).toBe(true)
    })
})

describe("Reno back on his legacy visual (GRI-61)", () => {
    it("plays the single punch of his class again: the thrust row and impact of the contract, under the same keys", () => {
        const legacy = migratedCreatureVisual("reno", new Set(["reno"]))
        expect(legacy).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
        expect(legacy).not.toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        CreatureVisualRegistry.register("reno", legacy)

        const { scene, anims } = createCreatureScene()
        const reno = CharacterRegistry.create("reno", scene, "reno-legacy") as Character

        const rng = vi.spyOn(phaser.runtime.Math.RND, "weightedPick")
        expect(attacksPicked(reno)).toEqual(new Set([LEGACY_CLASS_ATTACK_ACTION]))
        expect(rng).not.toHaveBeenCalled()
        // No bow on the legacy sheet: the shard leaves from the sprite origin, as before the migration.
        shards.length = 0
        Object.assign(reno, { target: { active: true }, x: 120, y: 80, active: true, facing: "left" })
        ;(reno as Reno).landAttack()
        expect(shards[0]).toMatchObject({ x: 120, y: 80 })
        expect(reno.getAttackAnimationImpactFrame(LEGACY_CLASS_ATTACK_ACTION)).toBe(RENO_LEGACY_ATTACK.impactFrame)
        for (const [column, direction] of directions.entries()) {
            const animation = anims.get(creatureAnimationKey("reno", LEGACY_CLASS_ATTACK_ACTION, direction))
            const start = RENO_LEGACY_ATTACK.startingFrame + column * LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW
            expect(animation.frames.map((frame) => Number(frame.textureFrame))).toEqual(Array.from({ length: RENO_LEGACY_ATTACK.usedFramesPerRow }, (_, index) => start + index))
            expect(anims.exists(creatureAnimationKey("reno", "attacking1", direction))).toBe(false)
            expect(anims.exists(creatureAnimationKey("reno", "casting", direction))).toBe(false)
        }
    })

    it("shows the legacy portrait with the legacy visual and the rig portrait with the atlas", () => {
        expect(characterPortraitPath("reno", new Set())).toBe(rigPortraitPath("reno"))
        expect(characterPortraitPath("reno", new Set(["reno"]))).toBe(legacyPortraitPath("reno"))
    })

    it("a saved Reno comes back identical with either visual: saves never store the visual", () => {
        const { scene } = createCreatureScene()
        const withAtlas = CharacterRegistry.create("reno", scene, "reno-save") as Character
        withAtlas.levelUpTo(2)
        const dto = withAtlas.getDto()

        CreatureVisualRegistry.register("reno", migratedCreatureVisual("reno", new Set(["reno"])))
        const { scene: reloaded } = createCreatureScene()
        const withLegacy = CharacterRegistry.create("reno", reloaded, dto.id) as Character
        withLegacy.loadFromDto(dto)

        expect(withLegacy.getDto()).toEqual(dto)
    })
})
