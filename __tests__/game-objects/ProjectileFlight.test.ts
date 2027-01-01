import { EventEmitter } from "node:events"
import { FakeAnimationManager } from "../support/fakeAnimationManager"
import { fxTextures } from "../support/fxTextures"
import { permissive } from "../support/phaserRuntimeStub"
import { EdnoSpectralShield } from "../../src/game/fx/EdnoSpectralShield"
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
        anims = {
            generateFrameNumbers: () => [],
            isPlaying: false,
            stop: vi.fn(() => { this.anims.isPlaying = false }),
        }
        setFrame = vi.fn()
        get scaleX() { return this.scale }
        preUpdate() {}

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
        pipeline = "MultiPipeline"
        setPipeline(name: string) {
            this.pipeline = name
            return this
        }
        resetPipeline() {
            this.pipeline = "MultiPipeline"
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
            this.anims.isPlaying = true
            return this
        }
        destroy() {
            this.anims.isPlaying = false
            this.emit("destroy")
            this.active = false
            this.scene = undefined
            this.removeAllListeners()
        }
    }

    const Phaser = {
        BlendModes: { ADD: 1 },
        Physics: { Arcade: { Sprite } },
        Events: { EventEmitter: NodeEmitter },
        Math: {
            Angle: { Between: (x1: number, y1: number, x2: number, y2: number) => Math.atan2(y2 - y1, x2 - x1) },
            Distance: { Between: (x1: number, y1: number, x2: number, y2: number) => Math.hypot(x2 - x1, y2 - y1) },
        },
        Scenes: { Events: { SHUTDOWN: "shutdown", POST_UPDATE: "postupdate" } },
    }
    ;(globalThis as unknown as { Phaser: typeof Phaser }).Phaser = Phaser
    return { default: Phaser, Events: Phaser.Events, Math: Phaser.Math }
})
vi.mock("../../src/game/scenes/Game", () => ({ Game: class {} }))
vi.mock("../../src/game/creature/Creature", () => ({ Creature: class {} }))
vi.mock("../../src/game/ui/DamageNumbers", () => ({}))
vi.mock("../../src/game/fx/FxSprite", () => ({ FxSprite: class {} }))
vi.mock("../../src/game/objects/StatusEffect/Dot", () => ({ Dot: class {} }))
vi.mock("../../src/game/creature/character/Character", async () => {
    const { EventEmitter: NodeEmitter } = await import("node:events")

    // Minimal combat surface used by Archer and the arrows it fires.
    class Character extends NodeEmitter {
        x = 0
        y = 0
        active = true
        casting = false
        attackDamage = 40
        abilityPower = 0
        target?: { x: number; y: number }
        enemyTeam: unknown
        constructor(
            public scene: unknown,
            public name: string,
            public id: string
        ) {
            super()
        }
        getEnemyTeam() {
            return this.enemyTeam
        }
        calculateDamage(value: number) {
            return { value, crit: false }
        }
        onAttackLand() {}
        onHit() {}
        extractAnimationsFromSpritesheet() {}
    }

    return { Character }
})

import type { Creature } from "../../src/game/creature/Creature"
import { Archer } from "../../src/game/creature/classes/Archer"
import { Vania } from "../../src/game/creature/classes/Vania"
import { vaniaVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import { LAHERCE_VOLLEY_ARROWS, LAHERCE_VOLLEY_DAMAGE_RATIO } from "../../src/game/creature/classes/LaherceVolley"
import { Arrow } from "../../src/game/objects/Projectile/Arrow"
import { Holybolt } from "../../src/game/objects/Projectile/Holybolt"
import { Snowball } from "../../src/game/objects/Projectile/Snowball"
import { EarthDrill } from "../../src/game/objects/Projectile/EarthDrill"
import { HolyShield } from "../../src/game/objects/Projectile/HolyShield"
import { IceShard } from "../../src/game/objects/Projectile/IceShard"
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

type Member = EventEmitter & { destroy(): void }

/** Mirrors Phaser's Group: members leave on their own destroy, and clear iterates by index. */
class FakeGroup {
    entries: Member[] = []
    private readonly listeners = new Map<Member, () => void>()

    get size() {
        return this.entries.length
    }

    add(member: Member) {
        if (this.entries.includes(member)) return this
        this.entries.push(member)
        const listener = () => this.remove(member)
        this.listeners.set(member, listener)
        member.once("destroy", listener)
        return this
    }

    remove(member: Member) {
        const listener = this.listeners.get(member)
        if (listener) member.off("destroy", listener)
        this.listeners.delete(member)
        this.entries = this.entries.filter((entry) => entry !== member)
        return this
    }

    clear(_removeFromScene: boolean, destroyChild: boolean) {
        for (let index = 0; index < this.entries.length; index++) {
            const member = this.entries[index]
            const listener = this.listeners.get(member)
            if (listener) member.off("destroy", listener)
            if (destroyChild) member.destroy()
        }
        this.entries = []
        this.listeners.clear()
        return this
    }
}

function makeScene() {
    let now = 0
    const timers = new Set<{ at: number; callback: () => void }>()
    const colliders: ColliderRecord[] = []
    const lights = new Set<object>()
    const tweens = new Set<object>()
    const updateHandlers = new Set<() => void>()
    const projectiles = new FakeGroup()
    const perRoundFx = new FakeGroup()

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
        add: {
            existing: () => undefined,
            sprite: (x: number, y: number, key: string): Phaser.GameObjects.Sprite => new Phaser.Physics.Arcade.Sprite(scene as never, x, y, key),
        },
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
        projectiles,
        perRoundFx,
        textures: { ...fxTextures, exists: () => true },
        /** Same cleanup as `Game.clearFloor`, used by floor change and game reset. */
        clearFloor() {
            perRoundFx.clear(true, true)
            projectiles.clear(true, true)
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
        anims: new FakeAnimationManager(),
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
        perRoundFx: perRoundFx.size,
        gamestateListeners: EventBus.listenerCount("gamestate"),
    })

    const recordsOf = (object: unknown, kind: ColliderRecord["kind"]) => colliders.filter((record) => record.object === object && record.kind === kind)
    const hit = (projectile: unknown, enemy: unknown) => recordsOf(projectile, "overlap")[0].callback(projectile, enemy)
    const hitWall = (projectile: unknown) => recordsOf(projectile, "wall")[0].callback(projectile, {})

    return { scene, advance, live, recordsOf, hit, hitWall, timers }
}

const clean = { timers: 0, colliders: 0, lights: 0, tweens: 0, updateHandlers: 0, projectiles: 0, perRoundFx: 0, gamestateListeners: 0 }

function makeEnemy(x: number, y = 0) {
    return Object.assign(new EventEmitter(), { x, y, active: true, takeDamage: vi.fn(() => 1) })
}

function makeOwner(scene: unknown, enemies: ReturnType<typeof makeEnemy>[] = []) {
    return Object.assign(new EventEmitter(), {
        x: 0,
        y: 0,
        scene,
        active: true,
        attackDamage: 10,
        abilityPower: 10,
        abilityName: "Test",
        combat: { canLandAttack: vi.fn(() => true) },
        beginBasicHit: vi.fn(() => true),
        onAttackLand: vi.fn(),
        onHit: vi.fn(),
        calculateDamage: vi.fn((value: number) => ({ value, crit: false })),
        getEnemyTeam: () => ({ minions: {}, getChildren: () => enemies.filter((enemy) => enemy.active) }),
    })
}

function flightLimit(projectile: Projectile) {
    return projectileFlightLimitMs(projectile.speed, Math.hypot(1024, 768))
}

afterEach(() => {
    EventBus.removeAllListeners("gamestate")
})

describe("Laherce volley lifecycle", () => {
    it("Archer.castAbility leaves nothing behind after repeated volleys hit, lodge and expire", () => {
        const { scene, advance, live, hit, hitWall, recordsOf } = makeScene()
        const first = makeEnemy(200, 0)
        const second = makeEnemy(200, 40)
        const archer = new Archer(scene as unknown as Game, "laherce-test")
        Object.assign(archer, { enemyTeam: { minions: {}, getChildren: () => [first, second] }, target: first })
        const calculateDamage = vi.spyOn(archer, "calculateDamage")
        const volleys = 3
        const impactsPerVolley = 3

        for (let volley = 0; volley < volleys; volley++) {
            first.takeDamage.mockClear()
            second.takeDamage.mockClear()

            archer.castAbility()

            const arrows = [...scene.projectiles.entries] as unknown as Arrow[]
            expect(arrows).toHaveLength(LAHERCE_VOLLEY_ARROWS)
            expect(arrows.every((arrow) => arrow.active)).toBe(true)
            for (const arrow of arrows) expect(arrow.pipeline).toBe("Light2D")
            expect(live()).toMatchObject({ lights: 0, tweens: 0, updateHandlers: 0 })
            expect(scene.anims.createCalls).toBe(1)
            expect(live().timers).toBe(LAHERCE_VOLLEY_ARROWS)
            expect(archer.casting).toBe(false)

            // One impact per arrow, even if its overlap repeats.
            hit(arrows[0], first)
            hit(arrows[0], first)
            hit(arrows[1], first)
            const minionOverlap = recordsOf(arrows[2], "overlap")[1]
            minionOverlap.callback(arrows[2], second)
            hit(arrows[2], second)
            hitWall(arrows[3])

            const expected = archer.attackDamage * LAHERCE_VOLLEY_DAMAGE_RATIO
            expect(first.takeDamage).toHaveBeenCalledTimes(2)
            expect(second.takeDamage).toHaveBeenCalledTimes(1)
            for (const call of [...first.takeDamage.mock.calls, ...second.takeDamage.mock.calls] as unknown[][]) {
                expect(call).toEqual([expected, archer, "normal", false, true, archer.abilityName])
            }

            advance(Math.max(flightLimit(arrows[4]), PROJECTILE_WALL_LINGER_MS))

            expect(arrows.every((arrow) => arrow.scene === undefined)).toBe(true)
            expect(live()).toEqual(clean)
        }

        expect(calculateDamage).toHaveBeenCalledTimes(volleys * impactsPerVolley)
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
        if (projectile instanceof Arrow) {
            expect(projectile.pipeline).toBe("Light2D")
            expect(projectile.anims.stop).toHaveBeenCalledOnce()
            expect(projectile.setFrame).toHaveBeenCalledWith("arrow-0")
        } else {
            expect(projectile.sprite).toBe("fx-soul-knife")
            expect(projectile.anims.stop).toHaveBeenCalledOnce()
            expect(projectile.setFrame).toHaveBeenCalledWith("soul-knife-0")
        }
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

    it("floor cleanup discards a fading lodged arrow and every projectile in flight", () => {
        const { scene, advance, live, hitWall } = makeScene()
        const owner = makeOwner(scene)
        const lodged = new Arrow(scene as unknown as Game, 0, 0, owner as unknown as Creature).fireAtAngle(0, 0, 0)
        const flying = [0, 1, 2].map(() => new SoulKnife(scene as unknown as Game, 0, 0, owner as unknown as Creature).fireAtAngle(0, 0, 0))

        hitWall(lodged)
        expect(live().projectiles).toBe(flying.length)
        expect(live().perRoundFx).toBe(1)
        expect(live().tweens).toBeGreaterThan(0)

        // Debug "reset game" (gameOver) clears and rebuilds the floor without a gamestate change.
        scene.clearFloor()

        expect(lodged.scene).toBeUndefined()
        expect(flying.every((knife) => knife.scene === undefined)).toBe(true)
        expect(live()).toEqual(clean)

        advance(PROJECTILE_WALL_LINGER_MS)
        expect(scene.onHitFx).toHaveBeenCalledOnce()
        expect(live()).toEqual(clean)
    })

    it.each([IceShard,Holybolt])("%s shatters on the first wall contact", (Kind) => {
        const { scene, live, hitWall } = makeScene()
        const owner = makeOwner(scene)
        const shard = new Kind(scene as unknown as Game, 0, 0, owner as unknown as Creature).fireAtAngle(0, 0, 0)

        expect(live()).toMatchObject({ lights: 1, tweens: 1, updateHandlers: 1 })
        hitWall(shard)

        expect(shard.scene).toBeUndefined()
        expect(scene.onHitFx).toHaveBeenCalledOnce()
        expect(live()).toEqual(clean)
    })

    it.each([
        ["Arrow", Arrow],
        ["IceShard", IceShard],
        ["Holybolt", Holybolt],
        ["SoulKnife", SoulKnife],
        ["Snowball", Snowball],
    ] as const)("%s that misses is discarded by the flight limit while combat goes on", (_name, Kind) => {
        const { scene, advance, live } = makeScene()
        const owner = makeOwner(scene)
        const projectile = new Kind(scene as unknown as Game, 0, 0, owner as unknown as Creature).fireAtAngle(0, 0, 0)

        advance(flightLimit(projectile) - 1)
        expect(projectile.active).toBe(true)
        if (projectile instanceof Holybolt) expect(projectile.light).toBeDefined()

        advance(1)
        expect(scene.state).toBe("fighting")
        if (projectile instanceof Holybolt) expect(scene.onHitFx).not.toHaveBeenCalled()
        expect(projectile.scene).toBeUndefined()
        expect(live()).toEqual(clean)
    })
})

describe("Projectile hits and trajectory", () => {
    it("keeps simultaneous Holybolt targets independent and clears the binding on angular relaunch", () => {
        const { scene, hit, live } = makeScene()
        const a = makeEnemy(100) as unknown as Creature
        const b = makeEnemy(120) as unknown as Creature
        const owner = Object.assign(makeOwner(scene), { target: a })
        const shoot = () => new Holybolt(scene as unknown as Game, 0, 0, owner as unknown as Creature).fire(owner.target)
        const first = shoot()
        owner.target = b
        const second = shoot()
        hit(first, b)
        hit(second, a)
        expect(owner.onAttackLand).not.toHaveBeenCalled()
        hit(second, b)
        hit(first, a)
        hit(shoot().fireAtAngle(0), a)
        expect(owner.onAttackLand.mock.calls).toEqual([["holy", b], ["holy", a], ["holy", a]])
        expect(live()).toEqual(clean)
    })

    it.each(["dead", "removed", "moved"])("doesn't transfer a Holybolt when its target is %s", (reason) => {
        const { scene, hit, live, advance } = makeScene()
        const target = makeEnemy(100)
        const owner = makeOwner(scene)
        const bolt = new Holybolt(scene as unknown as Game, 0, 0, owner as unknown as Creature).fire(target as unknown as Creature)
        if (reason === "moved") target.y += 100
        else {
            target.active = false
            target.emit(reason === "dead" ? "died" : "destroy")
            hit(bolt, target)
        }
        hit(bolt, makeEnemy(100))
        expect(bolt.active).toBe(true)
        expect(owner.onAttackLand).not.toHaveBeenCalled()
        advance(flightLimit(bolt))
        expect(scene.onHitFx).not.toHaveBeenCalled()
        expect(live()).toEqual(clean)
    })

    it.each([
        { name: "Arrow", Kind: Arrow },
        { name: "Silver Bolt", Kind: Arrow, visual: vaniaVisuals.bolt },
        { name: "Snowball", Kind: Snowball },
        { name: "SoulKnife", Kind: SoulKnife },
        { name: "Holybolt", Kind: Holybolt },
    ])("Edno intercepts $name and releases its flight resources while the shield is still up", ({ Kind, visual }) => {
        const { scene, live, recordsOf } = makeScene()
        const zone = Object.assign(new EventEmitter(), { destroy: vi.fn(() => zone.emit('destroy')) })
        Object.assign(scene.add, {
            graphics: () => permissive(Object.assign(new EventEmitter(), { destroy: vi.fn() })),
            zone: () => zone,
        })
        const edno = Object.assign(makeEnemy(100), { scene, team: {}, facing: "left", depth: 0 })
        const owner = Object.assign(makeOwner(scene, [edno]), { team: {} })
        const shield = new EdnoSpectralShield(edno as unknown as Creature, 1, () => {})
        const shieldOnly = live()
        const shot = Kind === Arrow
            ? new Arrow(scene as unknown as Game, 0, 0, owner as unknown as Creature, "basic", visual)
            : new Kind(scene as unknown as Game, 0, 0, owner as unknown as Creature)
        shot.fireAtAngle(0, 0, 0)
        if (shot instanceof Arrow && visual) Vania.prototype.makeSilverBolt.call(owner as never, shot)
        if (!(shot instanceof Snowball)) expect(shot.anims.isPlaying).toBe(true)
        expect(scene.projectiles.entries).toContain(shot)
        expect(live().timers).toBeGreaterThan(shieldOnly.timers)
        if (shot instanceof Holybolt) expect(live().lights).toBe(shieldOnly.lights + 1)
        expect(live().colliders).toBeGreaterThan(shieldOnly.colliders)
        expect(live().gamestateListeners).toBeGreaterThan(shieldOnly.gamestateListeners)

        recordsOf(zone, "overlap")[0].callback(zone, shot)

        expect(scene.state).toBe("fighting")
        expect(scene.projectiles.entries).not.toContain(shot)
        expect(shot.scene).toBeUndefined()
        expect(edno.takeDamage).not.toHaveBeenCalled()
        expect(owner.onAttackLand).not.toHaveBeenCalled()
        const impact = scene.perRoundFx.entries.find(member => member !== zone)!
        expect(live()).toEqual({ ...shieldOnly, gamestateListeners: shieldOnly.gamestateListeners + 1, perRoundFx: shieldOnly.perRoundFx + 1 })
        impact.emit('animationcomplete')
        expect(live()).toEqual(shieldOnly)
        shield.cleanup()
        expect(live()).toEqual(clean)
    })

    it.each([Arrow, SoulKnife, Holybolt])("%s keeps flying after the clip stops and turns with a deflection without changing velocity", Kind => {
        const { scene, hit, live } = makeScene()
        const enemy = makeEnemy(100)
        const owner = makeOwner(scene, [enemy])
        const arrow = new Kind(scene as unknown as Game, 0, 0, owner as unknown as Creature).fireAtAngle(0, 0, 0)
        arrow.anims.stop()
        Object.assign(arrow.body.velocity, { x: -120, y: 160 })
        arrow.preUpdate(100, 16)
        expect(arrow.rotation).toBeCloseTo(Math.atan2(160, -120))
        expect(arrow.pipeline).toBe("Light2D")
        expect(arrow.body.velocity).toEqual({ x: -120, y: 160 })
        if (arrow instanceof Holybolt) expect(arrow.light).toBeDefined()
        hit(arrow, enemy)
        expect(owner.onAttackLand).toHaveBeenCalledOnce()
        expect(live()).toEqual(clean)
    })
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

    it("HolyShield breaks ties by team order and cannot relaunch after round cleanup", () => {
        const { scene, hit, live } = makeScene()
        const enemies = [makeEnemy(60, 0), makeEnemy(60, 80), makeEnemy(60, -80)]
        const owner = makeOwner(scene, enemies)
        const shield = new HolyShield(scene as unknown as Game, 0, 0, owner as unknown as Creature)
        shield.fire(enemies[0] as unknown as Creature)
        shield.setPosition(60, 0)
        hit(shield, enemies[0])
        expectHeading(shield, enemies[0], enemies[1])
        EventBus.emit("gamestate", "idle")
        shield.fire(enemies[1] as unknown as Creature)
        expect(enemies[1].takeDamage).not.toHaveBeenCalled()
        expect(live()).toEqual(clean)
    })

    it("HolyShield turns toward the nearest new enemy on each bounce, with a single flight timer, and ends on the last one", () => {
        const { scene, hit, live } = makeScene()
        const enemies = [makeEnemy(60, 0), makeEnemy(60, 90), makeEnemy(-40, 20), makeEnemy(220, 210), makeEnemy(-230, -160)]
        const owner = makeOwner(scene, enemies)
        const shield = new HolyShield(scene as unknown as Game, 0, 0, owner as unknown as Creature)
        const bounces = shield.bounces
        shield.fire(enemies[0] as unknown as Creature)

        const struck: typeof enemies = []
        let current = enemies[0]
        for (let index = 0; index < bounces; index++) {
            expect(live().timers).toBe(1)
            // The shield reaches its current target before the overlap resolves.
            shield.setPosition(current.x, current.y)
            hit(shield, current)
            struck.push(current)

            if (index === bounces - 1) break

            const next = nearestUnstruck(current, enemies, struck)
            expectHeading(shield, current, next)
            current = next
        }

        for (const enemy of enemies) {
            expect(enemy.takeDamage).toHaveBeenCalledTimes(struck.includes(enemy) ? 1 : 0)
        }
        expect(struck).toHaveLength(bounces)
        expect(shield.scene).toBeUndefined()
        expect(live()).toEqual(clean)
    })

    it("EarthDrill pierces through the shared launch: one impact per enemy and it keeps flying until discarded", () => {
        const { scene, advance, hit, live } = makeScene()
        const enemies = [makeEnemy(80, 20), makeEnemy(160, 40)]
        const owner = makeOwner(scene, enemies)
        const drill = new EarthDrill(scene as unknown as Game, 0, 0, owner as unknown as Creature, 30, "Earth Drill")
        drill.fire(enemies[1] as unknown as Creature)
        const velocity = { ...drill.body.velocity }

        hit(drill, enemies[0])
        hit(drill, enemies[0])
        expect(drill.active).toBe(true)
        hit(drill, enemies[1])
        hit(drill, enemies[1])

        for (const enemy of enemies) expect(enemy.takeDamage).toHaveBeenCalledOnce()
        expect(drill.active).toBe(true)
        expect(drill.body.velocity).toEqual(velocity)

        advance(flightLimit(drill))
        expect(drill.scene).toBeUndefined()
        expect(owner.listenerCount("died")).toBe(0)
        expect(live()).toEqual(clean)
    })
})

function nearestUnstruck<T extends { x: number; y: number }>(from: T, enemies: T[], struck: T[]): T {
    const candidates = enemies.filter((enemy) => !struck.includes(enemy))
    return candidates.reduce((best, enemy) =>
        Math.hypot(enemy.x - from.x, enemy.y - from.y) < Math.hypot(best.x - from.x, best.y - from.y) ? enemy : best
    )
}

/** The projectile restarted from `from` and its velocity points at `to`. */
function expectHeading(projectile: Projectile, from: { x: number; y: number }, to: { x: number; y: number }) {
    expect(projectile.startX).toBe(from.x)
    expect(projectile.startY).toBe(from.y)
    const { x, y } = projectile.body.velocity
    expect(Math.atan2(y, x)).toBeCloseTo(Math.atan2(to.y - from.y, to.x - from.x))
    expect(Math.hypot(x, y)).toBeCloseTo(projectile.speed)
}

describe("Round end during flight", () => {
    it("disposes both flying and lodged knives on idle, even with late overlaps", () => {
        const { scene, advance, hitWall, hit, live } = makeScene()
        const enemy = makeEnemy(100)
        const owner = makeOwner(scene, [enemy])
        const knives = [0, 1].map(angle => new SoulKnife(scene as unknown as Game, 0, 0, owner as unknown as Creature).fireAtAngle(angle, 0, 0))
        hitWall(knives[0])
        const delay = flightLimit(knives[1]) + PROJECTILE_WALL_LINGER_MS
        EventBus.emit("gamestate", "idle")
        expect(live()).toEqual(clean)
        for (const knife of knives) {
            hit(knife, enemy)
            knife.destroy()
        }
        advance(delay)
        expect(owner.onAttackLand).not.toHaveBeenCalled()
        expect(live()).toEqual(clean)
    })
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

describe("Projectile light under a graphics preset switch", () => {
    async function attachController(scene: ReturnType<typeof makeScene>["scene"], preset: "high" | "normal" | "low") {
        const { GraphicsQualityController } = await import("../../src/game/systems/Graphics/GraphicsQualityController")
        const { GRAPHICS_PRESET_STORAGE_KEY } = await import("../../src/game/systems/Graphics/GraphicsQuality")
        const store = new Map([[GRAPHICS_PRESET_STORAGE_KEY, preset]])
        const controller = new GraphicsQualityController<object>({
            capabilities: { webgl: true },
            bus: new EventEmitter(),
            storage: { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => void store.set(key, value), removeItem: () => undefined },
            lights: { add: () => scene.lights.addLight(), remove: (light) => void scene.lights.removeLight(light) },
        })
        Object.assign(scene, { graphicsQuality: controller })
        return controller
    }

    it.each(["wall", "expire", "destroy", "revoke", "denied", "minion", "full"])("Silver Bolt: %s releases the optional light and flight resources", async (end) => {
        const { scene, live, advance, hitWall, recordsOf } = makeScene()
        const controller = await attachController(scene, end === "denied" ? "low" : end === "full" ? "normal" : "high")
        if (end === "full") {
            for (let i = 0; i < controller.profile.lights.maxDynamicLights; i++) controller.lightBudget.acquire(0, 0, 1, 0, 1)
        }
        const enemy = makeEnemy(100)
        const owner = makeOwner(scene, [enemy])
        const arrow = new Arrow(scene as never, 0, 0, owner as never, "basic", vaniaVisuals.bolt).fireAtAngle(0, 0, 0)
        Vania.prototype.makeSilverBolt.call(owner as never, arrow)
        expect(live()).toMatchObject({ tweens: 0, updateHandlers: 0 })
        expect(!!arrow.light).toBe(!["denied", "full"].includes(end))
        if (arrow.light) {
            const follow = vi.spyOn(arrow.light, "setPosition")
            arrow.setPosition(10, 20).preUpdate(16, 16)
            expect(follow).toHaveBeenCalledWith(10, 20)
        }
        if (end === "wall") {
            hitWall(arrow)
            expect(arrow.setFrame).toHaveBeenCalledWith("silver-bolt-0")
            expect(live()).toMatchObject({ lights: 0, colliders: 0, perRoundFx: 1 })
        } else if (end === "destroy") arrow.destroy(true)
        else if (end !== "expire") {
            if (end === "revoke") controller.setPreset("low")
            if (end !== "minion") expect(arrow.light).toBeUndefined()
            expect(arrow).toMatchObject({ active: true, visible: true, sprite: "fx-silver-bolt" })
            const overlaps = recordsOf(arrow, "overlap")
            overlaps[1].callback(arrow, enemy)
            overlaps[0].callback(arrow, enemy)
            expect(enemy.takeDamage).toHaveBeenCalledExactlyOnceWith(expect.any(Number), owner, "true", false, true, owner.abilityName, "basic-attack")
            expect(owner.onHit).toHaveBeenCalledExactlyOnceWith(enemy)
        }
        advance(Math.max(flightLimit(arrow), PROJECTILE_WALL_LINGER_MS))
        if (end !== "full") expect(controller.lightBudget.inUse).toBe(0)
        controller.dispose()
        expect(live()).toEqual(clean)
    })

    it.each(["wall", "minion", "team", "clear"])("snowball keeps flying after light revocation until %s", async (end) => {
        const { scene, live, recordsOf, hitWall } = makeScene()
        const controller = await attachController(scene, "high")
        const enemy = makeEnemy(100), owner = makeOwner(scene, [enemy])
        const shot = new Snowball(scene as unknown as Game, 0, 0, owner as unknown as Creature).fireAtAngle(0)
        owner.emit("died")
        expect(live().lights).toBe(1)
        controller.setPreset("low")
        expect(live()).toMatchObject({ lights: 0, tweens: 0, updateHandlers: 1 })
        expect(shot.active).toBe(true)
        if (end === "wall") {
            hitWall(shot)
            hitWall(shot)
            expect(scene.onHitFx).toHaveBeenCalledOnce()
        } else if (end === "clear") scene.clearFloor()
        else {
            const contact = recordsOf(shot, "overlap")[end === "team" ? 0 : 1].callback
            contact(shot, enemy)
            contact(shot, enemy)
            expect(owner.onAttackLand).toHaveBeenCalledWith("cold", enemy)
            expect(owner.onAttackLand).toHaveBeenCalledOnce()
        }
        expect(live()).toEqual(clean)
        controller.dispose()
    })

    it("arrows receive scene light without leasing a light across presets", async () => {
        const { scene, live } = makeScene()
        const controller = await attachController(scene, "high")
        const owner = makeOwner(scene, [makeEnemy(100)])
        const arrow = new Arrow(scene as unknown as Game, 0, 0, owner as unknown as Creature).fireAtAngle(0, 0, 0)
        for (const preset of ["high", "normal", "low", "high"] as const) {
            controller.setPreset(preset)
            expect(arrow).toMatchObject({ active: true, visible: true, pipeline: "Light2D" })
            expect(controller.lightBudget.inUse).toBe(0)
            expect(live()).toMatchObject({ lights: 0, tweens: 0, updateHandlers: 0 })
        }
        arrow.destroy()
        controller.dispose()
    })

    it("keeps a knife visible and able to hit minions when the light budget is full", async () => {
        const { scene, live, recordsOf, hit } = makeScene()
        const controller = await attachController(scene, "normal")
        const enemy = makeEnemy(100)
        const owner = makeOwner(scene, [enemy])
        const knives = Array.from({ length: controller.lightBudget.capacity + 1 }, () =>
            new SoulKnife(scene as unknown as Game, 0, 0, owner as unknown as Creature).fireAtAngle(0, 0, 0))
        const knife = knives.at(-1)!
        expect(live().lights).toBe(controller.lightBudget.capacity)
        expect(knife.light).toBeUndefined()
        expect(knife.visible && knife.anims.isPlaying).toBe(true)
        recordsOf(knife, "overlap")[1].callback(knife, enemy)
        hit(knife, makeEnemy(200))
        expect(owner.onAttackLand).toHaveBeenCalledExactlyOnceWith("dark", enemy)
        scene.clearFloor()
        expect(live()).toEqual(clean)
        controller.dispose()
    })

    it.each([SoulKnife, Holybolt])("%s: Alto → Econômico releases light, tween and listener without interrupting flight", async (Kind) => {
        const { scene, live, hit } = makeScene()
        const controller = await attachController(scene, "high")
        const enemy = makeEnemy(100)
        const owner = makeOwner(scene, [enemy])
        const knife = new Kind(scene as unknown as Game, 0, 0, owner as unknown as Creature).fireAtAngle(0, 0, 0)

        expect(live().lights).toBe(1)
        expect(live().tweens).toBe(1)
        expect(live().updateHandlers).toBe(1)

        controller.setPreset("low")
        expect(live().lights).toBe(0)
        expect(live().tweens).toBe(0)
        expect(live().updateHandlers).toBe(0)
        expect(controller.lightBudget.inUse).toBe(0)
        expect(knife.light).toBeUndefined()
        expect(knife.active).toBe(true)
        expect(knife.body.velocity.x).toBeGreaterThan(0)

        hit(knife, enemy)
        expect(owner.onAttackLand).toHaveBeenCalledOnce()
        expect(live()).toEqual(clean)
    })
})
