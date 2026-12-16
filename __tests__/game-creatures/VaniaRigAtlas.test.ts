import { afterEach, describe, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"

// GRI-58: Vania plays her rig atlas or, when chosen in the debug menu, her legacy LPC sheet. Both
// visuals give the class the same attack contract: `attacking1`/`attacking2` on the crossbow row,
// landing at that row's impact moment.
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
import type { Creature } from "../../src/game/creature/Creature"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { characterPortraitPath, rigAtlasMigration, rigAtlasPaths } from "../../src/game/creature/visual/CreatureVisualMigration"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW, lpcAttackRowImpactFraction, VANIA_ATTACK_ROW } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { migratedCreatureVisual, rigAtlasVisualOrDefault } from "../../src/game/creature/visual/migratedCreatureVisual"
import { SpritesheetCreatureVisualDefinition, SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { createCreatureScene } from "../support/creatureWorld"
import { Arrow } from "../../src/game/objects/Projectile/Arrow"
import type { Vania } from "../../src/game/creature/classes/Vania"
import { VANIA_ATLAS_MUZZLE } from "../../src/game/creature/classes/VaniaCrossbow"

void Game

const directions = ["up", "left", "down", "right"] as const
const attacks = ["attacking1", "attacking2"] as const

function atlas(): JsonAtlasData & { animations: Record<string, string[]>; meta: { legacy: unknown } } {
    const { atlasPath } = rigAtlasPaths("vania", "character", "lpc")
    return JSON.parse(readFileSync(join(process.cwd(), "public/assets", atlasPath), "utf8"))
}

/** Hits of `landAttack`'s trigger while the attack animation runs from its first to its last frame. */
function hitsDuring(creature: Creature, action: (typeof attacks)[number], frameCount: number): number {
    const key = creatureAnimationKey("vania", action, "down")
    Object.assign(creature, { anims: { get: () => null }, play: () => creature })
    let hits = 0
    creature.onAnimationFrame(key, creature.getAttackAnimationImpactFrame(action), () => hits++)
    for (let index = 1; index <= frameCount; index++) creature.emit("animationupdate", { key }, { index })
    creature.emit("animationcomplete")
    return hits
}

/**
 * Arcade body double with the placement rule of Phaser's `Body.updateFromGameObject`: the body sits at
 * `x + scaleX · (offset.x − displayOriginX)`, rotation ignored. The arrow keeps it for its flight.
 */
function installArcadeBody(arrow: Arrow) {
    const body = {
        offset: { x: 0, y: 0 },
        velocity: { x: 0, y: 0 },
        setOffset(x: number, y: number) {
            body.offset = { x, y }
            return body
        },
    }
    // The arrow texture (particles/arrow.webp, 640x320) with the Arrow origin (0, 0.5).
    Object.assign(arrow, { body, displayOriginX: 0, displayOriginY: 160 })
}

/** Radius of the arrow's hit circle (`Projectile` calls `setCircle(2)` in texture pixels). */
const ARROW_HIT_RADIUS = 2

/** Body position for the arrow drawn at (x, y); without `offset`, the one its launch from (x, y) gives it. */
function bodyAt(arrow: Arrow, x: number, y: number, offset = { x: 0, y: 0 }) {
    return { x: x + arrow.scaleX * (offset.x - arrow.displayOriginX), y: y + arrow.scaleY * (offset.y - arrow.displayOriginY) }
}

function arrowBody(arrow: Arrow) {
    const corner = bodyAt(arrow, arrow.x, arrow.y, arrow.body.offset)
    const center = { x: corner.x + ARROW_HIT_RADIUS * arrow.scaleX, y: corner.y + ARROW_HIT_RADIUS * arrow.scaleY }
    return { start: corner, center, direction: { x: Math.cos(arrow.rotation), y: Math.sin(arrow.rotation) } }
}

/** Distance along a straight flight at which it comes within `radius` of a creature, if it ever does. */
function reach(start: { x: number; y: number }, direction: { x: number; y: number }, enemy: Creature, radius: number): number | undefined {
    const along = (enemy.x - start.x) * direction.x + (enemy.y - start.y) * direction.y
    if (along < 0) return undefined
    const across = Math.hypot(start.x + direction.x * along - enemy.x, start.y + direction.y * along - enemy.y)
    return across <= radius ? along : undefined
}

/** Vania at (100, 200) lands one attack on the target, through the real `landAttack` and `Arrow.fire`. */
function shoot(scene: { state: string }, vania: Vania, target: Creature, attack: (typeof attacks)[number], direction: (typeof directions)[number]): Arrow {
    scene.state = "fighting"
    vania.setPosition(100, 200)
    Object.assign(vania, { target, active: true, anims: { ...vania.anims, currentAnim: { key: creatureAnimationKey("vania", attack, direction) } } })
    let fired: Arrow | undefined
    const fire = Arrow.prototype.fire
    const spy = vi.spyOn(Arrow.prototype, "fire").mockImplementation(function (this: Arrow, ...args: Parameters<Arrow["fire"]>) {
        installArcadeBody(this)
        fired = this
        return fire.apply(this, args)
    })
    try {
        vania.landAttack()
    } finally {
        spy.mockRestore()
    }
    if (!fired) throw new Error("landAttack fired no arrow")
    return fired
}

const registered = CreatureVisualRegistry.get("vania")!

afterEach(() => {
    CreatureVisualRegistry.register("vania", registered)
    vi.restoreAllMocks()
})

describe("Vania on her rig atlas (GRI-58)", () => {
    it("is a migrated LPC character whose atlas sits next to, not over, the legacy sheet and portrait", () => {
        expect(rigAtlasMigration("vania")).toEqual({ name: "vania", kind: "character", legacy: "lpc" })
        expect(rigAtlasPaths("vania", "character", "lpc")).toEqual({
            texturePath: "spritesheets/characters/vania-rig.png",
            atlasPath: "spritesheets/characters/vania-rig.json",
        })
        expect(atlas().meta.legacy).toEqual({ path: "spritesheets/characters/vania.png", layout: "lpc", attackRow: VANIA_ATTACK_ROW })
        expect(registered).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(characterPortraitPath("vania", new Set())).toBe("portraits/vania-rig.webp")
        expect(characterPortraitPath("vania", new Set(["vania"]))).toBe("portraits/vania.webp")
    })

    it("picks one of the two attacks like the other creatures, both landing at the crossbow row's moment", () => {
        const { scene } = createCreatureScene()
        const vania = CharacterRegistry.create("vania", scene, "vania-atlas")
        const impacts = getJsonAtlasImpactFrames(atlas())

        for (let roll = 0; roll < 20; roll++) expect(vania.getAttackingAnimation()).toMatch(/^attacking[12]$/)
        for (const action of attacks) {
            const frames = scene.anims.get(creatureAnimationKey("vania", action, "down")).frames.length
            expect(vania.getAttackAnimationImpactFrame(action)).toBe(impacts.get(action))
            expect((impacts.get(action)! - 1) / frames).toBeCloseTo(lpcAttackRowImpactFraction(VANIA_ATTACK_ROW), 9)
            expect(hitsDuring(vania, action, frames)).toBe(1)
        }
        expect(scene.anims.exists(creatureAnimationKey("vania", "attacking", "down"))).toBe(false)
    })

    it("alternates her two shots without touching the run's random generator", () => {
        const { scene } = createCreatureScene()
        const vania = CharacterRegistry.create("vania", scene, "vania-rng")
        const original = phaser.runtime.Math.RND
        const calls: string[] = []
        phaser.runtime.Math.RND = new Proxy(original, {
            get: (target, key) => {
                const value = Reflect.get(target, key)
                return typeof value === "function" ? (...args: unknown[]) => (calls.push(String(key)), value.apply(target, args)) : value
            },
        })
        try {
            const drawn = Array.from({ length: 6 }, () => vania.getAttackingAnimation())
            expect(new Set(drawn)).toEqual(new Set(attacks))
            for (let index = 1; index < drawn.length; index++) expect(drawn[index]).not.toBe(drawn[index - 1])
        } finally {
            phaser.runtime.Math.RND = original
        }
        expect(calls).toEqual([])
    })

    it("draws the bolt (and the Silver Bolt light) at the crossbow on the impact frame, with the body on the old line", () => {
        const { scene } = createCreatureScene()
        const vania = CharacterRegistry.create("vania", scene, "vania-muzzle") as Vania
        const target = CharacterRegistry.create("vania", scene, "vania-target")
        target.setPosition(300, 260)
        const silver = vi.spyOn(vania, "makeSilverBolt").mockImplementation(() => undefined)

        for (const attack of attacks) {
            for (const direction of directions) {
                const offset = VANIA_ATLAS_MUZZLE[attack][direction]
                const arrow = shoot(scene, vania, target, attack, direction)
                // Drawn at the crossbow...
                expect({ x: arrow.x, y: arrow.y }, `${attack} ${direction}`).toEqual({ x: 100 + offset.x * vania.scaleX, y: 200 + offset.y * vania.scaleY })
                // ...while the body sits where an arrow launched from her origin has it.
                expect(arrowBody(arrow).start, `${attack} ${direction}`).toEqual(bodyAt(arrow, 100, 200))
            }
        }
        // Every third shot is the Silver Bolt, lit from the same crossbow point.
        expect(silver).toHaveBeenCalled()
        for (const [, from] of silver.mock.calls) expect(from).not.toEqual({ x: 100, y: 200 })
    })

    it.each(["atlas", "legacy"] as const)("with the %s visual, an enemy crossing only the drawn line never takes the arrow from the target", (visual) => {
        if (visual === "legacy") CreatureVisualRegistry.register("vania", migratedCreatureVisual("vania", new Set(["vania"])))
        const { scene } = createCreatureScene()
        const vania = CharacterRegistry.create("vania", scene, `vania-${visual}-crossing`) as Vania
        const target = CharacterRegistry.create("vania", scene, `vania-${visual}-target`)
        const blocker = CharacterRegistry.create("vania", scene, `vania-${visual}-blocker`)
        const drawnY = 200 + VANIA_ATLAS_MUZZLE.attacking1.right.y
        const radii = new Map<Creature, number>([
            [target, 32],
            [blocker, 16],
        ])
        target.setPosition(300, 200)
        // The blocker's lower edge reaches just past the line the atlas draws the arrow on, and stops
        // well short of the line the arrow's body flies on.
        blocker.setPosition(200, drawnY - radii.get(blocker)! + 2)

        const arrow = shoot(scene, vania, target, "attacking1", "right")
        const body = arrowBody(arrow)
        const firstHit = [blocker, target]
            .map((enemy) => ({ enemy, along: reach(body.center, body.direction, enemy, radii.get(enemy)!) }))
            .filter((hit) => hit.along !== undefined)
            .sort((left, right) => left.along! - right.along!)[0]?.enemy

        expect(firstHit).toBe(target)
        expect(body.start).toEqual(bodyAt(arrow, 100, 200))
        if (visual === "atlas") expect(reach({ x: arrow.x, y: arrow.y }, body.direction, blocker, radii.get(blocker)!), "the drawn arrow does cross the blocker").toBeDefined()
        else expect({ x: arrow.x, y: arrow.y }).toEqual({ x: 100, y: 200 })
    })

    it("repeated Vanias reuse the shared animations and texture", () => {
        const { scene, anims } = createCreatureScene()
        CharacterRegistry.create("vania", scene, "vania-1")
        const created = anims.createCalls
        for (let copy = 0; copy < 4; copy++) CharacterRegistry.create("vania", scene, `vania-copy-${copy}`)
        expect(anims.createCalls).toBe(created)
        expect(CreatureVisualRegistry.get("vania")?.textureKey).toBe("vania")
    })
})

describe("Vania back on her legacy LPC sheet", () => {
    it("the debug menu choice plays the LPC sheet (not an SVG) under the same texture key", () => {
        const legacy = migratedCreatureVisual("vania", new Set(["vania"]))
        expect(legacy).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
        expect(legacy).not.toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(legacy.textureKey).toBe("vania")
    })

    it("keeps the old launch point, the sprite origin, on the legacy sheet", () => {
        CreatureVisualRegistry.register("vania", migratedCreatureVisual("vania", new Set(["vania"])))
        const { scene } = createCreatureScene()
        const vania = CharacterRegistry.create("vania", scene, "vania-legacy-muzzle") as Vania
        vania.setPosition(100, 200)
        Object.assign(vania, { anims: { ...vania.anims, currentAnim: { key: creatureAnimationKey("vania", "attacking1", "left") } } })
        expect(vania.muzzle()).toEqual({ x: 100, y: 200 })
    })

    it("plays both attacks on the crossbow row of each direction, landing on the row's impact frame once", () => {
        CreatureVisualRegistry.register("vania", migratedCreatureVisual("vania", new Set(["vania"])))
        const { scene, anims } = createCreatureScene()
        const vania = CharacterRegistry.create("vania", scene, "vania-legacy")

        for (const action of attacks) {
            directions.forEach((direction, column) => {
                const animation = anims.get(creatureAnimationKey("vania", action, direction))
                const start = VANIA_ATTACK_ROW.startingFrame + column * LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW
                expect(animation.frames.map((frame) => frame.textureFrame)).toEqual(
                    Array.from({ length: VANIA_ATTACK_ROW.usedFramesPerRow }, (_, index) => start + index)
                )
            })
            expect(vania.getAttackAnimationImpactFrame(action)).toBe(VANIA_ATTACK_ROW.impactFrame)
            expect(hitsDuring(vania, action, VANIA_ATTACK_ROW.usedFramesPerRow)).toBe(1)
        }
        expect(anims.exists(creatureAnimationKey("vania", "casting", "down"))).toBe(false)
    })

    it("without its migration entry, the registry falls back to the LPC sheet for good", () => {
        const registry = readFileSync(join(process.cwd(), "src/game/creature/CharacterRegistry.ts"), "utf8")
        expect(registry).toContain('CharacterRegistry.register("vania", Vania, rigAtlasVisualOrDefault("vania"))')
        expect(registry).toContain("visual ?? SpritesheetCreatureVisualDefinition.character(name)")
        expect(rigAtlasVisualOrDefault("vania")).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        // A creature without an entry gets no visual from it: the registry installs its default LPC sheet.
        expect(rigAtlasVisualOrDefault("rodolfo")).toBeUndefined()
    })
})
