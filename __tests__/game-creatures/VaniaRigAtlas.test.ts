import { impactFraction } from "../support/rigClips"
import { RIG_TIMING } from "../../scripts/creature-rig/reference"
import { creatureRig, characterPortraitPath } from "../../src/game/creature/visual/CreatureRigCatalog"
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

import { Game } from "../../src/game/scenes/Game"
import type { Creature } from "../../src/game/creature/Creature"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { createCreatureScene } from "../support/creatureWorld"
import { permissive } from "../support/phaserRuntimeStub"
import { Arrow } from "../../src/game/objects/Projectile/Arrow"
import type { Vania } from "../../src/game/creature/classes/Vania"
import { VANIA_ATLAS_MUZZLE } from "../../src/game/creature/classes/VaniaCrossbow"

void Game

const directions = ["up", "left", "down", "right"] as const
const attacks = ["attacking1", "attacking2"] as const

function atlas(): JsonAtlasData & { animations: Record<string, string[]> } {
    const { atlasPath } = creatureRig("vania")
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
        offset: arrow.body.offset,
        velocity: { x: 0, y: 0 },
        setOffset(x: number, y: number) {
            body.offset = { x, y }
            return body
        },
    }
    expect(arrow.body.sourceWidth * arrow.scaleX).toBeCloseTo(0.2)
    Object.assign(arrow, { body })
    syncBody(arrow)
}

/** `Body.updateFromGameObject`: the body follows the sprite (start of each physics step). */
function syncBody(arrow: Arrow) {
    arrow.body.position = bodyAt(arrow, arrow.x, arrow.y, arrow.body.offset)
}

function bodyAt(arrow: Arrow, x: number, y: number, offset?: { x: number; y: number }) {
    if (!offset) return { x, y: y - 8 } // WebP reference in world coordinates
    return { x: x + arrow.scaleX * (offset.x - arrow.displayOriginX), y: y + arrow.scaleY * (offset.y - arrow.displayOriginY) }
}

function arrowBody(arrow: Arrow) {
    const corner = bodyAt(arrow, arrow.x, arrow.y, arrow.body.offset)
    const center = corner // Arcade floors the half-width to zero.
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
    it("picks one of the two attacks like the other creatures, both landing at the crossbow row's moment", () => {
        const { scene } = createCreatureScene()
        const vania = CharacterRegistry.create("vania", scene, "vania-atlas")
        const impacts = getJsonAtlasImpactFrames(atlas())

        for (let roll = 0; roll < 20; roll++) expect(vania.getAttackingAnimation()).toMatch(/^attacking[12]$/)
        for (const action of attacks) {
            const frames = scene.anims.get(creatureAnimationKey("vania", action, "down")).frames.length
            expect(vania.getAttackAnimationImpactFrame(action)).toBe(impacts.get(action))
            expect((impacts.get(action)! - 1) / frames).toBeCloseTo(RIG_TIMING.strike.impactFractions.attacking1, 9)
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
        const silver = vi.spyOn(vania, "makeSilverBolt")
        Object.assign(vania, { anims: { ...vania.anims, currentAnim: { key: "vania-idle-right" } } })
        expect(vania.flashCrossbow(0, false)).toBeUndefined()
        const flashes: { at: { x: number; y: number }; silver: boolean; flash: ReturnType<Vania["flashCrossbow"]> }[] = []
        const flash = vania.flashCrossbow.bind(vania)
        vi.spyOn(vania, "flashCrossbow").mockImplementation((angle, isSilver) => {
            const created = flash(angle, isSilver)
            flashes.push({ at: vania.muzzle(), silver: isSilver, flash: created })
            return created
        })

        for (const attack of attacks) {
            vania.setScale(attack === "attacking1" ? 1 : 1.5)
            for (const direction of directions) {
                const offset = VANIA_ATLAS_MUZZLE[attack][direction]
                const arrow = shoot(scene, vania, target, attack, direction)
                // The arrow is seen from the impact frame, on its own hit line from her origin...
                expect({ x: arrow.x, y: arrow.y, visible: arrow.visible, alpha: arrow.alpha }, `${attack} ${direction}`).toEqual({ x: 100, y: 200, visible: true, alpha: 1 })
                expect(arrowBody(arrow).start, `${attack} ${direction}`).toEqual(bodyAt(arrow, 100, 200))
                // ...and the drawn crossbow flashes where it fires.
                expect(flashes.at(-1)!.flash, `${attack} ${direction}`).toBeDefined()
                expect(flashes.at(-1)!.at, `${attack} ${direction}`).toEqual({ x: 100 + offset.x * vania.scaleX, y: 200 + offset.y * vania.scaleY })
                const current = flashes.at(-1)!
                expect(current.flash).toMatchObject({
                    ...current.at,
                    rotation: arrow.rotation,
                    depth: vania.depth + 1,
                    sprite: current.silver ? "fx-silver-bolt-flash" : "fx-crossbow-flash",
                })
                current.flash!.destroy()
                arrow.destroy()
            }
        }
        // Every third shot is the Silver Bolt: its light rides the arrow, its flash is the silver one.
        expect(silver).toHaveBeenCalled()
        for (const call of silver.mock.calls) expect(call).toHaveLength(1)
        expect(flashes.filter((shot) => shot.silver)).toHaveLength(silver.mock.calls.length)
    })

    it("fires two independent cycles at impact, skipping interrupted attacks", () => {
        const { scene } = createCreatureScene()
        scene.state = "fighting"
        const target = CharacterRegistry.create("vania", scene, "victim")
        target.setPosition(300, 200)
        const shooters = ["a", "b"].map((id) => CharacterRegistry.create("vania", scene, id) as Vania)
        const fire = vi.spyOn(Arrow.prototype, "fire")
        const impacts = getJsonAtlasImpactFrames(atlas())
        for (const u of shooters) {
            u.setPosition(100, 200)
            vi.spyOn(u, "updateFacingDirection").mockImplementation(() => undefined)
            Object.assign(u, {
                target,
                active: true,
                anims: { get: () => null },
                play: ({ key }: { key: string }) => {
                    Object.assign(u.anims, { currentAnim: { key } })
                    return u
                },
            })
            vi.spyOn(u, "flashCrossbow")
        }
        for (let i = 0; i < 7; i++) for (const u of shooters) {
            const before = fire.mock.calls.length
            u.startAttack()
            const key = u.anims.currentAnim!.key
            const action = attacks[i % 2]
            expect(key).toContain(action)
            const index = impacts.get(action)!
            u.emit("animationupdate", { key }, { index: index - 1 })
            expect(fire).toHaveBeenCalledTimes(before)
            if (i === 6) u.emit("animationstop")
            u.emit("animationupdate", { key }, { index })
            u.emit("animationcomplete")
            expect(fire).toHaveBeenCalledTimes(before + Number(i < 6))
            if (i === 6) continue
            const silver = i % 3 === 2
            const arrow = fire.mock.contexts.at(-1)!
            expect(arrow.sprite).toBe(silver ? "fx-silver-bolt" : "fx-arrow")
            expect(u.attacksCount).toBe((i + 1) % 3)
            expect(u.flashCrossbow).toHaveBeenCalledTimes(i + 1)
            expect(u.flashCrossbow).toHaveBeenLastCalledWith(arrow.rotation, silver)
            vi.mocked(u.flashCrossbow).mock.results.at(-1)!.value.destroy()
            arrow.destroy()
        }
        fire.mockRestore()
        shoot(scene, shooters[0], target, "attacking1", "right").destroy()
        expect(shooters.map(u => u.attacksCount)).toEqual([1, 0])
        shooters[0].refreshStats()
        expect(shooters[0].attacksCount).toBe(0)
        vi.mocked(shooters[0].flashCrossbow).mock.results.at(-1)!.value.destroy()
    })

    it.each([
        ["atlas", "arrow"],
        ["atlas", "Silver Bolt"],
    ] as const)("with the %s visual, an enemy right in front of her takes the %s, seen on every frame up to the contact", (visual, shot) => {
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
        blocker.health = target.health = 1000
        const radii = new Map<Creature, number>([
            [target, 32],
            [blocker, 8],
        ])
        target.setPosition(300, 200)
        if (shot === "Silver Bolt") vania.attacksCount = 2
        const before = overlaps.length
        const flash = vi.spyOn(vania, "flashCrossbow")
        const arrow = shoot(scene, vania, target, "attacking1", "right")
        flash.mock.results[0].value.emit("animationcomplete")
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
        const onHit = vi.spyOn(vania, "onHit")
        const calculate = vi.spyOn(vania, "calculateDamage")
        const targetDamage = vi.spyOn(target, "takeDamage").mockImplementation(() => undefined)
        expect(arrow.visible && arrow.alpha > 0, "seen right before the impact").toBe(true)
        arrowOverlaps[0].hit(arrow, blocker)
        expect(blockerDamage).toHaveBeenCalledTimes(1)
        if (shot === "Silver Bolt") {
            const { value, crit } = calculate.mock.results[0].value
            expect(blockerDamage).toHaveBeenCalledWith(value, vania, "true", crit, true, vania.abilityName, "basic-attack")
            expect(onHit).toHaveBeenCalledExactlyOnceWith(blocker)
        }
        expect(blockerDamage.mock.calls[0][1]).toBe(vania)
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
