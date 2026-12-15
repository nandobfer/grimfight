import { EventEmitter } from "node:events"
import { afterEach, describe, expect, it, vi } from "vitest"

vi.mock("phaser", async () => {
    const { EventEmitter: NodeEmitter } = await import("node:events")

    class Sprite extends NodeEmitter {
        scene: unknown
        x: number
        y: number
        active = true
        visible = true
        rotation = 0
        alpha = 1
        scale = 1
        width = 64
        height = 64
        body?: { velocity: { x: number; y: number }; enable: boolean; allowGravity: boolean }
        anims = { generateFrameNumbers: () => [] }

        constructor(scene: unknown, x: number, y: number) {
            super()
            this.scene = scene
            this.x = x
            this.y = y
        }

        setActive(value: boolean) {
            this.active = value
            return this
        }
        setVisible(value: boolean) {
            this.visible = value
            return this
        }
        setPosition(x: number, y: number) {
            this.x = x
            this.y = y
            return this
        }
        setRotation(value: number) {
            this.rotation = value
            return this
        }
        setVelocity(value: number) {
            if (this.body) {
                this.body.velocity.x = value
                this.body.velocity.y = value
            }
            return this
        }
        setScale(value: number) {
            this.scale = value
            return this
        }
        setAlpha(value: number) {
            this.alpha = value
            return this
        }
        toggleFlipX() {
            return this
        }
        toggleFlipY() {
            return this
        }
        setDepth() {
            return this
        }
        setCircle() {
            return this
        }
        setPipeline() {
            return this
        }
        resetPipeline() {
            return this
        }
        setTint() {
            return this
        }
        setOrigin() {
            return this
        }
        setSize() {
            return this
        }
        setOffset() {
            return this
        }
        play() {
            return this
        }
        destroy() {
            this.emit("destroy")
            this.active = false
            this.scene = undefined
            this.removeAllListeners()
        }
    }

    const Phaser = {
        Physics: { Arcade: { Sprite } },
        Events: { EventEmitter: NodeEmitter },
        Math: {
            Angle: { Between: (x1: number, y1: number, x2: number, y2: number) => Math.atan2(y2 - y1, x2 - x1) },
            Distance: { Between: (x1: number, y1: number, x2: number, y2: number) => Math.hypot(x2 - x1, y2 - y1) },
        },
        Scenes: { Events: { SHUTDOWN: "shutdown", POST_UPDATE: "postupdate" } },
    }
    // HolyShield and LightningBolt rely on the global Phaser namespace.
    ;(globalThis as unknown as { Phaser: typeof Phaser }).Phaser = Phaser
    return { default: Phaser, Events: Phaser.Events, Math: Phaser.Math }
})
vi.mock("../../src/game/scenes/Game", () => ({ Game: class {} }))
vi.mock("../../src/game/creature/Creature", () => ({ Creature: class {} }))
vi.mock("../../src/game/ui/DamageNumbers", () => ({}))
vi.mock("../../src/game/fx/FxSprite", () => ({}))
vi.mock("../../src/game/fx/visual/EffectVisualRegistry", () => ({ EffectVisualRegistry: { get: () => undefined } }))
vi.mock("../../src/game/objects/StatusEffect/Dot", () => ({ Dot: class {} }))

import type { Creature } from "../../src/game/creature/Creature"
import { laherceVolleyAngles } from "../../src/game/creature/classes/LaherceVolley"
import { Arrow } from "../../src/game/objects/Projectile/Arrow"
import { HolyShield } from "../../src/game/objects/Projectile/HolyShield"
import { IceShard } from "../../src/game/objects/Projectile/IceShard"
import { LightningBolt } from "../../src/game/objects/Projectile/Lightningbolt"
import type { Projectile } from "../../src/game/objects/Projectile/Projectile"
import { PROJECTILE_WALL_LINGER_MS, projectileFlightLimitMs } from "../../src/game/objects/Projectile/ProjectileLifecycle"
import { SoulKnife } from "../../src/game/objects/Projectile/SoulKnife"
import type { Game } from "../../src/game/scenes/Game"
import { EventBus } from "../../src/game/tools/EventBus"

type Callback = (a: unknown, b: unknown) => void

interface ColliderRecord {
    kind: "wall" | "overlap"
    object: unknown
    callback: Callback
    destroyed: boolean
}

function makeScene() {
    let now = 0
    const timers = new Set<{ at: number; callback: () => void }>()
    const colliders: ColliderRecord[] = []
    const lights = new Set<object>()
    const tweens = new Set<object>()
    const updateHandlers = new Set<() => void>()
    const projectiles = new Set<unknown>()

    const register = (kind: ColliderRecord["kind"], object: unknown, callback: Callback) => {
        const record: ColliderRecord = { kind, object, callback, destroyed: false }
        colliders.push(record)
        return { destroy: () => (record.destroyed = true) }
    }

    const scene = {
        state: "fighting" as "fighting" | "idle",
        time: {
            delayedCall(delay: number, callback: () => void) {
                const timer = { at: now + delay, callback }
                timers.add(timer)
                return { remove: () => timers.delete(timer) }
            },
        },
        add: { existing: () => undefined },
        physics: {
            add: {
                existing(object: { body?: unknown }) {
                    object.body = { velocity: { x: 0, y: 0 }, enable: true, allowGravity: true }
                },
                collider: (object: unknown, _walls: unknown, callback: Callback) => register("wall", object, callback),
                overlap: (object: unknown, _group: unknown, callback: Callback) => register("overlap", object, callback),
            },
            velocityFromRotation(angle: number, speed: number, velocity: { x: number; y: number }) {
                velocity.x = Math.cos(angle) * speed
                velocity.y = Math.sin(angle) * speed
            },
        },
        projectiles: {
            add: (object: unknown) => projectiles.add(object),
            remove: (object: unknown) => projectiles.delete(object),
        },
        walls: {},
        cameras: { main: { width: 1024, height: 768 } },
        lights: {
            addLight() {
                const light = { setPosition: () => light }
                lights.add(light)
                return light
            },
            removeLight: (light: object) => lights.delete(light),
        },
        tweens: {
            add() {
                const tween = { stop: vi.fn() }
                tweens.add(tween)
                return tween
            },
            remove: (tween: object) => tweens.delete(tween),
        },
        events: {
            on: (_event: string, handler: () => void) => updateHandlers.add(handler),
            off: (_event: string, handler: () => void) => updateHandlers.delete(handler),
        },
        anims: { exists: () => true, create: () => undefined },
        onHitFx: vi.fn(),
    }

    const advance = (ms: number) => {
        now += ms
        for (const timer of [...timers]) {
            if (timer.at > now || !timers.has(timer)) continue
            timers.delete(timer)
            timer.callback()
        }
    }

    const live = () => ({
        timers: timers.size,
        colliders: colliders.filter((record) => !record.destroyed).length,
        lights: lights.size,
        tweens: tweens.size,
        updateHandlers: updateHandlers.size,
        projectiles: projectiles.size,
        gamestateListeners: EventBus.listenerCount("gamestate"),
    })

    const recordsOf = (object: unknown, kind: ColliderRecord["kind"]) => colliders.filter((record) => record.object === object && record.kind === kind)
    const hit = (projectile: unknown, enemy: unknown) => recordsOf(projectile, "overlap")[0].callback(projectile, enemy)
    const hitWall = (projectile: unknown) => recordsOf(projectile, "wall")[0].callback(projectile, {})

    return { scene, advance, live, recordsOf, hit, hitWall, timers }
}

const clean = { timers: 0, colliders: 0, lights: 0, tweens: 0, updateHandlers: 0, projectiles: 0, gamestateListeners: 0 }

function makeEnemy(x: number, y = 0) {
    return Object.assign(new EventEmitter(), { x, y, active: true, takeDamage: vi.fn(() => 1) })
}

function makeOwner(scene: unknown, enemies: ReturnType<typeof makeEnemy>[] = []) {
    return {
        x: 0,
        y: 0,
        scene,
        active: true,
        attackDamage: 10,
        abilityPower: 10,
        abilityName: "Test",
        onAttackLand: vi.fn(),
        onHit: vi.fn(),
        calculateDamage: vi.fn((value: number) => ({ value, crit: false })),
        getEnemyTeam: () => ({ minions: {}, getChildren: () => enemies.filter((enemy) => enemy.active) }),
    }
}

function flightLimit(projectile: Projectile) {
    return projectileFlightLimitMs(projectile.speed, Math.hypot(1024, 768))
}

afterEach(() => {
    EventBus.removeAllListeners("gamestate")
})

describe("Laherce volley lifecycle", () => {
    it("leaves no timer, collider, light, tween or projectile behind after repeated volleys expire", () => {
        const { scene, advance, live } = makeScene()
        const owner = makeOwner(scene)

        for (let volley = 0; volley < 3; volley++) {
            const arrows = laherceVolleyAngles(0).map((angle) =>
                new Arrow(scene as unknown as Game, 0, 0, owner as unknown as Creature).fireAtAngle(angle, 0, 0)
            )
            expect(arrows.every((arrow) => arrow.active)).toBe(true)
            expect(live().timers).toBe(arrows.length)

            advance(flightLimit(arrows[0]))

            expect(arrows.every((arrow) => !arrow.active && arrow.scene === undefined)).toBe(true)
            expect(live()).toEqual(clean)
        }
    })

    it("fans the volley evenly around the aim direction", () => {
        const base = 0.4
        const angles = laherceVolleyAngles(base)
        const mean = angles.reduce((sum, angle) => sum + angle, 0) / angles.length
        expect(mean).toBeCloseTo(base)
        for (let index = 0; index < angles.length; index++) {
            expect(angles[index] - base).toBeCloseTo(base - angles[angles.length - 1 - index])
        }
    })
})

describe("Projectile walls", () => {
    it.each([
        ["Arrow", Arrow],
        ["SoulKnife", SoulKnife],
    ] as const)("%s lodges in the wall, stops hitting and vanishes after the linger", (_name, Kind) => {
        const { scene, advance, live, recordsOf, hit, hitWall } = makeScene()
        const enemy = makeEnemy(100)
        const owner = makeOwner(scene, [enemy])
        const projectile = new Kind(scene as unknown as Game, 0, 0, owner as unknown as Creature).fireAtAngle(0, 0, 0)

        hitWall(projectile)
        hitWall(projectile)

        expect(scene.onHitFx).toHaveBeenCalledOnce()
        expect(projectile.body.velocity).toEqual({ x: 0, y: 0 })
        expect(projectile.active).toBe(false)
        expect(live().lights).toBe(0)
        expect(live().projectiles).toBe(0)
        expect(recordsOf(projectile, "overlap").every((record) => record.destroyed)).toBe(true)

        hit(projectile, enemy)
        expect(owner.onAttackLand).not.toHaveBeenCalled()

        advance(PROJECTILE_WALL_LINGER_MS)
        expect(projectile.scene).toBeUndefined()
        expect(live()).toEqual(clean)
    })

    it("IceShard shatters on the first wall contact", () => {
        const { scene, live, hitWall } = makeScene()
        const owner = makeOwner(scene)
        const shard = new IceShard(scene as unknown as Game, 0, 0, owner as unknown as Creature).fireAtAngle(0, 0, 0)

        hitWall(shard)

        expect(shard.scene).toBeUndefined()
        expect(scene.onHitFx).toHaveBeenCalledOnce()
        expect(live()).toEqual(clean)
    })

    it.each([
        ["Arrow", Arrow],
        ["IceShard", IceShard],
        ["SoulKnife", SoulKnife],
    ] as const)("%s that misses is discarded by the flight limit while combat goes on", (_name, Kind) => {
        const { scene, advance, live } = makeScene()
        const owner = makeOwner(scene)
        const projectile = new Kind(scene as unknown as Game, 0, 0, owner as unknown as Creature).fireAtAngle(0, 0, 0)

        advance(flightLimit(projectile) - 1)
        expect(projectile.active).toBe(true)

        advance(1)
        expect(scene.state).toBe("fighting")
        expect(projectile.scene).toBeUndefined()
        expect(live()).toEqual(clean)
    })
})

describe("Projectile hits and trajectory", () => {
    it("flies toward the target and lands a single impact", () => {
        const { scene, hit, live } = makeScene()
        const enemy = makeEnemy(30, 40)
        const owner = makeOwner(scene, [enemy])
        const arrow = new Arrow(scene as unknown as Game, 0, 0, owner as unknown as Creature).fire(enemy as unknown as Creature)

        const angle = Math.atan2(40, 30)
        expect(arrow.rotation).toBeCloseTo(angle)
        expect(arrow.body.velocity.x).toBeCloseTo(Math.cos(angle) * arrow.speed)
        expect(arrow.body.velocity.y).toBeCloseTo(Math.sin(angle) * arrow.speed)

        hit(arrow, enemy)
        hit(arrow, enemy)

        expect(owner.onAttackLand).toHaveBeenCalledOnce()
        expect(live()).toEqual(clean)
    })

    it("HolyShield ricochets once per bounce with a single flight timer and ends on the last one", () => {
        const { scene, hit, live } = makeScene()
        const enemies = [makeEnemy(50), makeEnemy(100), makeEnemy(150), makeEnemy(200), makeEnemy(250)]
        const owner = makeOwner(scene, enemies)
        const shield = new HolyShield(scene as unknown as Game, 0, 0, owner as unknown as Creature)
        const bounces = shield.bounces
        shield.fire(enemies[0] as unknown as Creature)

        for (let index = 0; index < bounces; index++) {
            expect(live().timers).toBe(1)
            hit(shield, enemies[index])
        }

        const impacts = enemies.reduce((sum, enemy) => sum + enemy.takeDamage.mock.calls.length, 0)
        expect(impacts).toBe(bounces)
        expect(shield.scene).toBeUndefined()
        expect(live()).toEqual(clean)
    })

    it("LightningBolt does not relaunch once its bounces are spent", () => {
        const { scene, hit, live } = makeScene()
        const enemies = [makeEnemy(50), makeEnemy(100)]
        const owner = makeOwner(scene, enemies)
        const bolt = new LightningBolt(scene as unknown as Game, 0, 0, owner as unknown as Creature, 10, 1)
        bolt.fire(enemies[0] as unknown as Creature)
        const relaunch = vi.spyOn(bolt, "fireAtAngle")

        hit(bolt, enemies[0])

        expect(enemies[0].takeDamage).toHaveBeenCalledOnce()
        expect(relaunch).not.toHaveBeenCalled()
        expect(live()).toEqual(clean)
    })

    it("LightningBolt chains to the next enemy while bounces remain", () => {
        const { scene, hit, live } = makeScene()
        const enemies = [makeEnemy(50), makeEnemy(100)]
        const owner = makeOwner(scene, enemies)
        const bolt = new LightningBolt(scene as unknown as Game, 0, 0, owner as unknown as Creature, 10, 2)
        bolt.fire(enemies[0] as unknown as Creature)

        hit(bolt, enemies[0])
        expect(bolt.active).toBe(true)
        expect(live().timers).toBe(1)

        hit(bolt, enemies[1])
        expect(enemies[1].takeDamage).toHaveBeenCalledOnce()
        expect(live()).toEqual(clean)
    })
})

describe("Round end during flight", () => {
    it("removes projectiles in flight and never lets them launch or hit again", () => {
        const { scene, hit, live } = makeScene()
        const enemy = makeEnemy(100)
        const owner = makeOwner(scene, [enemy])
        const arrow = new Arrow(scene as unknown as Game, 0, 0, owner as unknown as Creature).fireAtAngle(0, 0, 0)
        const pending = new IceShard(scene as unknown as Game, 0, 0, owner as unknown as Creature)

        scene.state = "idle"
        EventBus.emit("gamestate", "idle")

        expect(arrow.scene).toBeUndefined()
        expect(pending.scene).toBeUndefined()
        expect(live()).toEqual(clean)

        // A delayed launch scheduled before the round ended.
        pending.fire(enemy as unknown as Creature)
        expect(pending.active).toBe(false)
        expect(live()).toEqual(clean)

        hit(arrow, enemy)
        expect(owner.onAttackLand).not.toHaveBeenCalled()
    })

    it("discards a projectile launched outside combat and ignores hits after combat ends", () => {
        const { scene, hit, live } = makeScene()
        const enemy = makeEnemy(100)
        const owner = makeOwner(scene, [enemy])

        scene.state = "idle"
        const late = new Arrow(scene as unknown as Game, 0, 0, owner as unknown as Creature).fire(enemy as unknown as Creature)
        expect(late.active).toBe(false)
        expect(live()).toEqual(clean)

        scene.state = "fighting"
        const arrow = new Arrow(scene as unknown as Game, 0, 0, owner as unknown as Creature).fireAtAngle(0, 0, 0)
        scene.state = "idle"
        hit(arrow, enemy)
        expect(owner.onAttackLand).not.toHaveBeenCalled()
        arrow.destroy()
    })
})
