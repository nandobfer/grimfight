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
import { LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW, lpcAttackRowImpactFraction, VANIA_ATTACK_ROW, VANIA_ATTACK_ROWS } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { migratedCreatureVisual, rigAtlasVisualOrDefault } from "../../src/game/creature/visual/migratedCreatureVisual"
import { SpritesheetCreatureVisualDefinition, SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { createCreatureScene } from "../support/creatureWorld"
import { permissive } from "../support/phaserRuntimeStub"
import { Arrow } from "../../src/game/objects/Projectile/Arrow"
import type { Vania } from "../../src/game/creature/classes/Vania"
import { VANIA_ATLAS_MUZZLE } from "../../src/game/creature/classes/VaniaCrossbow"

void Game

const directions = ["up", "left", "down", "right"] as const
const attacks = ["attacking1", "attacking2"] as const

function atlas(): JsonAtlasData & { animations: Record<string, string[]>; meta: { legacy: unknown } } {
    const { atlasPath } = rigAtlasPaths({ name: "vania", kind: "character", legacy: "lpc" })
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
        position: { x: 0, y: 0 },
        offset: { x: 0, y: 0 },
        velocity: { x: 0, y: 0 },
        setOffset(x: number, y: number) {
            body.offset = { x, y }
            return body
        },
    }
    // The arrow texture (particles/arrow.webp, 640x320) with the Arrow origin (0, 0.5).
    Object.assign(arrow, { body, displayOriginX: 0, displayOriginY: 160 })
    syncBody(arrow)
}

/** `Body.updateFromGameObject`: the body follows the sprite (start of each physics step). */
function syncBody(arrow: Arrow) {
    arrow.body.position = bodyAt(arrow, arrow.x, arrow.y, arrow.body.offset)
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

/**
 * Flies an arrow `distance` pixels in steps the way the game does (Arcade moves the arrow with its
 * body). Returns, per frame, how the arrow is drawn and where its body is.
 */
function fly(arrow: Arrow, direction: { x: number; y: number }, distance: number) {
    const drawn: { x: number; y: number; visible: boolean; alpha: number; body: { x: number; y: number }; center: { x: number; y: number } }[] = []
    const step = 5
    const record = () => {
        const { start, center } = arrowBody(arrow)
        drawn.push({ x: arrow.x, y: arrow.y, visible: arrow.visible, alpha: arrow.alpha, body: start, center })
    }
    record()
    for (let flown = step; flown <= distance; flown += step) {
        arrow.setPosition(arrow.x + direction.x * step, arrow.y + direction.y * step)
        syncBody(arrow)
        record()
    }
    return drawn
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
        expect(rigAtlasPaths({ name: "vania", kind: "character", legacy: "lpc" })).toEqual({
            texturePath: "spritesheets/characters/vania-rig.png",
            atlasPath: "spritesheets/characters/vania-rig.json",
            legacyPath: "spritesheets/characters/vania.png",
        })
        expect(atlas().meta.legacy).toEqual({ path: "spritesheets/characters/vania.png", layout: "lpc", attacks: VANIA_ATTACK_ROWS })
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

    it("flies the visible bolt (and the Silver Bolt light) from her origin, and flashes the crossbow drawn on the impact frame", () => {
        const { scene } = createCreatureScene()
        const vania = CharacterRegistry.create("vania", scene, "vania-muzzle") as Vania
        const target = CharacterRegistry.create("vania", scene, "vania-target")
        target.setPosition(300, 260)
        const silver = vi.spyOn(vania, "makeSilverBolt").mockImplementation(() => undefined)
        const flashes: { at: { x: number; y: number }; silver: boolean; flash: unknown }[] = []
        const flash = vania.flashCrossbow.bind(vania)
        vi.spyOn(vania, "flashCrossbow").mockImplementation((angle, isSilver) => {
            const created = flash(angle, isSilver)
            flashes.push({ at: vania.muzzle(), silver: isSilver, flash: created })
            return created
        })

        for (const attack of attacks) {
            for (const direction of directions) {
                const offset = VANIA_ATLAS_MUZZLE[attack][direction]
                const arrow = shoot(scene, vania, target, attack, direction)
                // The arrow is seen from the impact frame, on its own hit line from her origin...
                expect({ x: arrow.x, y: arrow.y, visible: arrow.visible, alpha: arrow.alpha }, `${attack} ${direction}`).toEqual({ x: 100, y: 200, visible: true, alpha: 1 })
                expect(arrowBody(arrow).start, `${attack} ${direction}`).toEqual(bodyAt(arrow, 100, 200))
                // ...and the drawn crossbow flashes where it fires.
                expect(flashes.at(-1)!.flash, `${attack} ${direction}`).toBeDefined()
                expect(flashes.at(-1)!.at, `${attack} ${direction}`).toEqual({ x: 100 + offset.x * vania.scaleX, y: 200 + offset.y * vania.scaleY })
            }
        }
        // Every third shot is the Silver Bolt: its light rides the arrow, its flash is the silver one.
        expect(silver).toHaveBeenCalled()
        for (const call of silver.mock.calls) expect(call).toHaveLength(1)
        expect(flashes.filter((shot) => shot.silver)).toHaveLength(silver.mock.calls.length)
    })

    it("has no crossbow flash with the LPC sheet, whose arrow already leaves her origin", () => {
        CreatureVisualRegistry.register("vania", migratedCreatureVisual("vania", new Set(["vania"])))
        const { scene } = createCreatureScene()
        const vania = CharacterRegistry.create("vania", scene, "vania-legacy-flash") as Vania
        const target = CharacterRegistry.create("vania", scene, "vania-legacy-flash-target")
        target.setPosition(300, 200)
        const flash = vi.spyOn(vania, "flashCrossbow")
        const arrow = shoot(scene, vania, target, "attacking1", "right")
        expect({ x: arrow.x, y: arrow.y, visible: arrow.visible, alpha: arrow.alpha }).toEqual({ x: 100, y: 200, visible: true, alpha: 1 })
        expect(flash).toHaveBeenCalledTimes(1)
        expect(flash.mock.results[0].value).toBeUndefined()
    })

    it.each([
        ["atlas", "arrow"],
        ["legacy", "arrow"],
        ["atlas", "Silver Bolt"],
        ["legacy", "Silver Bolt"],
    ] as const)("with the %s visual, an enemy right in front of her takes the %s, seen on every frame up to the contact", (visual, shot) => {
        if (visual === "legacy") CreatureVisualRegistry.register("vania", migratedCreatureVisual("vania", new Set(["vania"])))
        // The arrow's real overlap callbacks, as Arcade would run them on contact.
        const overlaps: { group: unknown; hit: (projectile: unknown, enemy: unknown) => void }[] = []
        const physics = permissive({
            add: permissive({
                overlap: (_object: unknown, group: unknown, hit: (projectile: unknown, enemy: unknown) => void) => {
                    overlaps.push({ group, hit })
                    return permissive({})
                },
            }),
        })
        const { scene } = createCreatureScene({ physics })
        const vania = CharacterRegistry.create("vania", scene, `vania-${visual}-${shot}-close`) as Vania
        const target = CharacterRegistry.create("vania", scene, `vania-${visual}-${shot}-close-target`)
        const blocker = CharacterRegistry.create("vania", scene, `vania-${visual}-${shot}-close-blocker`)
        const radii = new Map<Creature, number>([
            [target, 32],
            [blocker, 8],
        ])
        target.setPosition(300, 200)
        if (shot === "Silver Bolt") vania.attacksCount = 2
        const before = overlaps.length
        const arrow = shoot(scene, vania, target, "attacking1", "right")
        const arrowOverlaps = overlaps.slice(before)
        expect(arrowOverlaps.length).toBeGreaterThan(0)
        const body = arrowBody(arrow)
        // Right in front of her, across the line the arrow flies on.
        blocker.setPosition(body.center.x + 30, body.center.y)

        const order = [blocker, target]
            .map((enemy) => ({ enemy, along: reach(body.center, body.direction, enemy, radii.get(enemy)!) }))
            .filter((hit) => hit.along !== undefined)
            .sort((left, right) => left.along! - right.along!)
        expect(order[0]?.enemy, "the close enemy is the first the bolt meets").toBe(blocker)
        const contact = order[0].along! - radii.get(blocker)!

        // Frame by frame up to the contact: the bolt is seen, where its body is.
        const drawn = fly(arrow, body.direction, contact)
        expect(drawn.length).toBeGreaterThan(1)
        for (const point of drawn) {
            expect(point.visible && point.alpha > 0, `seen at ${point.x},${point.y}`).toBe(true)
            expect(point.body, `drawn on its body at ${point.x},${point.y}`).toEqual(bodyAt(arrow, point.x, point.y))
        }
        const last = drawn.at(-1)!
        expect(Math.hypot(last.center.x - blocker.x, last.center.y - blocker.y)).toBeLessThanOrEqual(radii.get(blocker)! + 5)

        // The contact: Arcade runs the arrow's overlap callback with the enemy it touches.
        const blockerDamage = vi.spyOn(blocker, "takeDamage").mockImplementation(() => undefined)
        const targetDamage = vi.spyOn(target, "takeDamage").mockImplementation(() => undefined)
        expect(arrow.visible && arrow.alpha > 0, "seen right before the impact").toBe(true)
        arrowOverlaps[0].hit(arrow, blocker)
        expect(blockerDamage).toHaveBeenCalledTimes(1)
        expect(blockerDamage.mock.calls[0][1]).toBe(vania)
        if (shot === "Silver Bolt") expect(blockerDamage.mock.calls[0][2]).toBe("true")
        expect(arrow.active, "the arrow ends on the hit").toBe(false)
        // Spent on the close enemy: touching the target afterwards does nothing.
        for (const overlap of arrowOverlaps) overlap.hit(arrow, target)
        expect(targetDamage).not.toHaveBeenCalled()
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
        expect(rigAtlasVisualOrDefault("unlisted-character")).toBeUndefined()
    })
})
