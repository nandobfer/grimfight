import { creatureRig } from "../../src/game/creature/visual/CreatureRigCatalog"
import { afterEach, describe, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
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

/** Shards Reno builds: where they were built, whether they were fired, and the big shot's changes. */
interface ShardRecord {
    visual?: string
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
        constructor(_scene: unknown, x: number, y: number, owner: { x: number; y: number }, speed: number, visual?: { textureKey: string }) {
            this.owner = owner
            this.speed = speed
            this.record = { x, y, visual: visual?.textureKey, scale: 0.15, bigHit: false, fire: vi.fn() }
            shards.push(this.record)
        }
        enlarge() {
            this.record.scale *= 2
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
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { RENO_SHOT_RELEASE, type RenoShot } from "../../src/game/creature/visual/RenoBowShot"
import type { Reno } from "../../src/game/creature/classes/Reno"
import { createCreatureScene } from "../support/creatureWorld"

void Game

const directions = ["up", "left", "down", "right"] as const
const registered = CreatureVisualRegistry.get("reno")!

function renoAtlas(): JsonAtlasData {
    return JSON.parse(readFileSync(join(process.cwd(), "public/assets", creatureRig("reno").atlasPath), "utf8")) as JsonAtlasData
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
        expect(anims.exists(creatureAnimationKey("reno", "attacking", "down"))).toBe(false)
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
        Object.assign(reno, { target, x: 300, y: 400, active: true })
        shards.length = 0

        const facings = ["left", "right", "down", "up", "left", "down", "right", "left", "up", "right"] as const
        for (const [index, facing] of facings.entries()) {
            reno.facing = facing
            const shot = reno.getAttackingAnimation() as RenoShot
            reno.landAttack()
            const shard = shards[index]
            expect(shard.visual).toBe((index + 1) % 5 === 0 ? "fx-reno-frost-lance" : undefined)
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
