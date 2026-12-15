/**
 * Proximity index lifecycle driven by the real game code: Creature.teleportTo, dashTo,
 * pounceToTarget, die and revive, CreatureGroup.add/remove/clear and Summon.summon. Every
 * case queries the neighbors before and after the operation within the same frame, so
 * removing any of the invalidation hooks makes the matching case fail.
 */
import { EventEmitter } from "node:events"
import { beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("phaser", async () => (await import("../game-items/phaserDeepMock")).createDeepPhaserMock())
// CreatureGroup reaches Phaser through the global, as in the browser build.
await vi.hoisted(async () => {
    const { createDeepPhaserMock } = await import("../game-items/phaserDeepMock")
    ;(globalThis as Record<string, unknown>).Phaser = createDeepPhaserMock().default
})
vi.mock("../../src/game/fx/MagicCircleFx", () => ({ MagicCircleFx: class {} }))
const summonFactory: { create?: () => unknown } = {}
vi.mock("../../src/game/creature/monsters/MonsterRegistry", () => ({ MonsterRegistry: { create: () => summonFactory.create?.() } }))

import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { Creature } from "../../src/game/creature/Creature"
import { CreatureGroup } from "../../src/game/creature/CreatureGroup"
import { AvoidanceController } from "../../src/game/creature/CreatureSteering"
import { Summon } from "../../src/game/systems/Summon"
import { CombatProximity, PROXIMITY_MOVE_MARGIN } from "../../src/game/systems/Movement/CombatProximity"
import { ArenaBounds, clampInsideArena, isInsideArena } from "../../src/game/systems/Movement/ArenaBounds"
import { CombatClock } from "../../src/game/systems/CombatClock"

void ItemRegistry // loaded first, as in the game (items before the classes that use them)

type Loose = Record<string, unknown>
type TweenConfig = { x: number; y: number; onComplete?: () => void }

// The deep Phaser double has no Group behavior: give the base class the few members
// CreatureGroup relies on, so its own add/remove/clear overrides run for real.
const GroupBase = Object.getPrototypeOf(CreatureGroup.prototype) as Loose
Object.assign(GroupBase, {
    add(this: { children: { entries: unknown[] } }, child: unknown) {
        this.children.entries.push(child)
        return this
    },
    remove(this: { children: { entries: unknown[] } }, child: unknown) {
        const index = this.children.entries.indexOf(child)
        if (index >= 0) this.children.entries.splice(index, 1)
        return this
    },
    clear(this: { children: { entries: unknown[] } }) {
        this.children.entries.length = 0
        return this
    },
    getChildren(this: { children: { entries: unknown[] } }) {
        return this.children.entries
    },
    contains(this: { children: { entries: unknown[] } }, child: unknown) {
        return this.children.entries.includes(child)
    },
    emit() {
        return true
    },
})

const BOUNDS: ArenaBounds = { left: 0, top: 0, right: 960, bottom: 512 }

function createWorld() {
    const world = { frame: 1, tweens: [] as TweenConfig[] }
    const scene: Loose = {
        state: "fighting",
        movementStrategy: "indexed",
        legacyMovementCounters: { pairs: 0, allocations: 0 },
        combatClock: new CombatClock(),
        game: { loop: { get frame() { return world.frame } } },
        arenaBounds: BOUNDS,
        grid: { worldToCell: () => undefined },
        tweens: {
            add: (config: TweenConfig) => {
                world.tweens.push(config)
                return { stop() {} }
            },
            remove() {},
        },
        events: { once() {}, off() {} },
        finishRound() {},
    }

    const makeGroup = (withMinions: boolean): CreatureGroup => {
        const group = Object.create(CreatureGroup.prototype) as CreatureGroup
        Object.assign(group, { scene, children: { entries: [] }, augments: new Set(), auras: new Set() })
        if (withMinions) (group as unknown as Loose).minions = makeGroup(false)
        return group
    }
    const player = makeGroup(true)
    const enemy = makeGroup(true)
    const groups = () => [player, player.minions, enemy, enemy.minions]

    const proximity = new CombatProximity<Creature>({
        currentFrame: () => world.frame,
        forEachCombatant: (visit) => {
            for (const group of groups()) for (const creature of group.getChildren()) visit(creature)
        },
    })
    scene.combatProximity = proximity
    Object.assign(scene, { playerTeam: player, enemyTeam: enemy })

    const near = (x: number, y: number, radius = 30) => proximity.queryCircle(x, y, radius, []).map((creature) => creature.id)

    return { world, scene, player, enemy, proximity, near }
}

function makeCreature(scene: Loose, id: string, x: number, y: number): Creature {
    const creature = Object.create(Creature.prototype) as Creature
    const emitter = new EventEmitter()
    Object.assign(creature, {
        id,
        name: id,
        x,
        y,
        active: true,
        canBeTargeted: true,
        scene,
        speed: 60,
        attackRange: 1,
        level: 1,
        depth: 1,
        facing: "down",
        moveLocked: false,
        frozen: false,
        attacking: false,
        displayWidth: 48,
        displayHeight: 48,
        body: {
            width: 40,
            height: 40,
            velocity: { x: 0, y: 0 },
            reset: (nx: number, ny: number) => {
                creature.x = nx
                creature.y = ny
            },
        },
        avoidance: new AvoidanceController(),
        avoidanceNeighbors: [],
        statusEffects: new Set(),
        items: new Set(),
        auras: new Set(),
        conditionsValues: new Map(),
        anims: { stop() {} },
        healthBar: { fadeOut() {}, destroy() {} },
        manaBar: { fadeOut() {}, destroy() {} },
        on: emitter.on.bind(emitter),
        once: emitter.once.bind(emitter),
        off: emitter.off.bind(emitter),
        emit: emitter.emit.bind(emitter),
        setPosition(nx: number, ny: number) {
            creature.x = nx
            creature.y = ny
            return creature
        },
        setVelocity(vx: number, vy: number) {
            creature.body.velocity.x = vx
            creature.body.velocity.y = vy
            return creature
        },
        play: () => creature,
        getAnimationTextureName: () => id,
        setRotation: () => creature,
        setDepth: () => creature,
        onDieFx() {},
        heal() {},
        resetUi() {},
        updateDepth() {},
    })
    return creature
}

/** Far enough that a stale bucket is never visited by a query at the new spot. */
const FAR = 400 + PROXIMITY_MOVE_MARGIN

describe("proximity index through the real movement and lifecycle code", () => {
    let world: ReturnType<typeof createWorld>

    beforeEach(() => {
        world = createWorld()
    })

    it("teleportTo: found at the new position in the same frame, not at the old one", () => {
        const unit = makeCreature(world.scene, "unit", 100, 100)
        world.player.add(unit)
        expect(world.near(100, 100)).toEqual(["unit"])

        unit.teleportTo(100 + FAR, 100)
        expect(world.near(100 + FAR, 100)).toEqual(["unit"])
        expect(world.near(100, 100)).toEqual([])
    })

    it("dashTo: re-indexes when the dash starts and when it lands", () => {
        const unit = makeCreature(world.scene, "unit", 100, 100)
        world.player.add(unit)
        world.near(100, 100)
        const rebuilds = world.proximity.stats.rebuilds

        unit.dashTo(100 + FAR, 100)
        world.near(100, 100)
        expect(world.proximity.stats.rebuilds).toBe(rebuilds + 1)

        // the tween moves the sprite, then completes in the same frame
        unit.x = 100 + FAR
        world.world.tweens.at(-1)!.onComplete!()
        expect(world.near(100 + FAR, 100)).toEqual(["unit"])
    })

    it("pounceToTarget: re-indexes when the leap starts and when it lands", () => {
        const unit = makeCreature(world.scene, "unit", 100, 100)
        const prey = makeCreature(world.scene, "prey", 100 + FAR, 300)
        ;(prey as unknown as Loose).randomPointAround = () => ({ x: 100 + FAR, y: 260 })
        world.player.add(unit)
        world.enemy.add(prey)
        world.near(100, 100)
        const rebuilds = world.proximity.stats.rebuilds

        unit.pounceToTarget(prey)
        world.near(100, 100)
        expect(world.proximity.stats.rebuilds).toBe(rebuilds + 1)

        unit.x = 100 + FAR
        unit.y = 260
        world.world.tweens.at(-1)!.onComplete!()
        expect(world.near(100 + FAR, 260)).toEqual(["unit"])
    })

    it("die: leaves the index in the same frame", () => {
        const unit = makeCreature(world.scene, "unit", 100, 100)
        const other = makeCreature(world.scene, "other", 110, 100)
        world.player.add(unit)
        world.player.add(other)
        world.near(100, 100)
        expect(world.proximity.size).toBe(2)

        unit.die()
        expect(world.near(100, 100)).toEqual(["other"])
        expect(world.proximity.size).toBe(1)
    })

    it("revive: back in the index in the same frame", () => {
        const unit = makeCreature(world.scene, "unit", 100, 100)
        world.player.add(unit)
        unit.active = false
        world.proximity.invalidate()
        expect(world.near(100, 100)).toEqual([])

        unit.revive()
        expect(world.near(100, 100)).toEqual(["unit"])
    })

    it("a split clone or summon joining a team is found in the same frame", () => {
        const slime = makeCreature(world.scene, "slime", 300, 300)
        world.enemy.add(slime)
        expect(world.near(300, 300)).toEqual(["slime"])

        const clone = makeCreature(world.scene, "slime-clone", 310, 300)
        world.enemy.add(clone)
        expect(world.near(300, 300)).toEqual(["slime", "slime-clone"])
    })

    it("a unit removed from its team leaves the index in the same frame", () => {
        const unit = makeCreature(world.scene, "unit", 100, 100)
        world.enemy.minions.add(unit)
        expect(world.near(100, 100)).toEqual(["unit"])

        world.enemy.minions.remove(unit)
        expect(world.near(100, 100)).toEqual([])
    })

    it("clearing a team for a new round drops its units in the same frame", () => {
        world.enemy.add(makeCreature(world.scene, "old", 100, 100))
        expect(world.near(100, 100)).toEqual(["old"])

        world.enemy.clear()
        expect(world.near(100, 100)).toEqual([])
    })
})

describe("Summon.summon next to a wall", () => {
    it("spawns inside the walls, is indexed right away and walks to its target", () => {
        const world = createWorld()
        // master standing by the bottom wall, facing it
        const master = makeCreature(world.scene, "necromancer", 480, BOUNDS.bottom - 30)
        master.facing = "down"
        const beyondWall = { x: 480, y: master.y + 90 }
        ;(master as unknown as Loose).randomPointAround = () => beyondWall
        expect(isInsideArena(beyondWall.x, beyondWall.y, BOUNDS)).toBe(false)
        world.enemy.add(master)

        const target = makeCreature(world.scene, "hero", 480, 120)
        world.player.add(target)
        master.target = target

        const summon = makeCreature(world.scene, "skeleton", -1000, -1000)
        ;(summon as unknown as Loose).reset = () => {}
        summonFactory.create = () => summon
        world.near(480, 120)

        expect(Summon.summon("skeleton", master)).toBe(summon)

        const radius = Summon.spawnRadius(summon)
        expect(summon.y + radius).toBeLessThanOrEqual(BOUNDS.bottom)
        expect(isInsideArena(summon.x, summon.y, BOUNDS)).toBe(true)
        expect(world.near(summon.x, summon.y, 1)).toContain("skeleton")
        expect(world.enemy.minions.contains(summon)).toBe(true)

        // walk with the real avoidance until in range, walls clamping the body
        const clock = world.scene.combatClock as CombatClock
        let reached = false
        for (let frame = 0; frame < 60 * 30 && !reached; frame++) {
            world.world.frame += 1
            clock.advance(1000 / 60)
            if (summon.isInAttackRange()) {
                reached = true
                break
            }
            summon.avoidOtherCharacters()
            const next = clampInsideArena(summon.x + summon.body.velocity.x / 60, summon.y + summon.body.velocity.y / 60, radius, BOUNDS)
            summon.x = next.x
            summon.y = next.y
        }
        expect(reached).toBe(true)
    })
})
