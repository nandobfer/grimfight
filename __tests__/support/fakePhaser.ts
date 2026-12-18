/**
 * Minimal Phaser stand-in for flow tests that instantiate real game classes in Node.
 * It tracks the resources the lifecycle fixes care about (tweens, lights, colliders, timers,
 * scene update listeners) and drives a scene clock scaled like `Game.setGameSpeed`, while
 * frame updates receive the raw delta, matching Phaser's scene update loop. Game rules read
 * the combat (simulated) time from `combatClock`, advanced at the start of every frame.
 */

import { CombatClock } from "../../src/game/systems/CombatClock"

type Listener = { fn: (...args: any[]) => unknown; context?: unknown; once: boolean }

export class FakeEmitter {
    private _listeners?: Map<string, Listener[]>

    private get listenersMap() {
        if (!this._listeners) this._listeners = new Map()
        return this._listeners
    }

    on(event: string, fn: (...args: any[]) => unknown, context?: unknown) {
        const list = this.listenersMap.get(event) ?? []
        list.push({ fn, context, once: false })
        this.listenersMap.set(event, list)
        return this
    }

    once(event: string, fn: (...args: any[]) => unknown, context?: unknown) {
        const list = this.listenersMap.get(event) ?? []
        list.push({ fn, context, once: true })
        this.listenersMap.set(event, list)
        return this
    }

    off(event: string, fn?: (...args: any[]) => unknown, context?: unknown) {
        const list = this.listenersMap.get(event)
        if (!list) return this
        const kept = list.filter((listener) => {
            if (fn && listener.fn !== fn) return true
            if (context !== undefined && listener.context !== context) return true
            return false
        })
        this.listenersMap.set(event, kept)
        return this
    }

    removeAllListeners(event?: string) {
        if (event) this.listenersMap.delete(event)
        else this.listenersMap.clear()
        return this
    }

    emit(event: string, ...args: unknown[]) {
        const list = this.listenersMap.get(event)
        if (!list || list.length === 0) return false
        for (const listener of [...list]) {
            if (listener.once) this.off(event, listener.fn, listener.context)
            listener.fn.apply(listener.context, args)
        }
        return true
    }

    listenerCount(event: string) {
        return this.listenersMap.get(event)?.length ?? 0
    }

    listeners(event: string) {
        return (this.listenersMap.get(event) ?? []).map((listener) => listener.fn)
    }

    eventNames() {
        return [...this.listenersMap.entries()].filter(([, list]) => list.length > 0).map(([event]) => event)
    }
}

export class FakeSprite extends FakeEmitter {
    scene: any
    x: number
    y: number
    texture: any
    active = true
    visible = true
    depth = 0
    angle = 0
    rotation = 0
    width = 64
    height = 64
    scaleX = 1
    scaleY = 1
    displayWidth = 64
    displayHeight = 64
    tint = 0xffffff
    body: any
    destroyed = false
    playing?: string
    anims = { generateFrameNumbers: () => [], stop: () => undefined }

    constructor(scene: any, x = 0, y = 0, texture?: any) {
        super()
        this.scene = scene
        this.x = x
        this.y = y
        this.texture = texture
    }

    setDepth(depth: number) {
        this.depth = depth
        return this
    }
    setScale(x: number, y = x) {
        this.scaleX = x
        this.scaleY = y
        return this
    }
    setPipeline() {
        return this
    }
    resetPipeline() {
        return this
    }
    setOrigin() {
        return this
    }
    play(key: unknown) {
        this.playing = String(key)
        return this
    }
    setTint(tint: number) {
        this.tint = tint
        return this
    }
    toggleFlipX() {
        return this
    }
    toggleFlipY() {
        return this
    }
    setActive(value: boolean) {
        this.active = value
        return this
    }
    setVisible(value: boolean) {
        this.visible = value
        return this
    }
    setAlpha() {
        return this
    }
    setCircle() {
        return this
    }
    setSize() {
        return this
    }
    setOffset() {
        return this
    }
    preUpdate() {}
    setRotation(rotation: number) {
        this.rotation = rotation
        return this
    }
    setPosition(x: number, y: number) {
        this.x = x
        this.y = y
        return this
    }
    setVelocity() {
        if (this.body) this.body.velocity = { x: 0, y: 0 }
        return this
    }
    clearFX() {
        return this
    }
    destroy(_fromScene?: boolean) {
        if (this.destroyed) return
        this.destroyed = true
        this.emit("destroy", this)
        this.active = false
        this.removeAllListeners()
        this.scene = undefined
    }
}

export class FakeTween {
    stopped = false
    constructor(
        private readonly manager: FakeTweenManager,
        readonly config: any
    ) {}
    stop() {
        this.stopped = true
        return this
    }
    remove() {
        this.manager.remove(this)
        return this
    }
}

export class FakeTweenManager {
    timeScale = 1
    readonly active = new Set<FakeTween>()
    add(config: any) {
        const tween = new FakeTween(this, config)
        this.active.add(tween)
        return tween
    }
    remove(tween: FakeTween) {
        this.active.delete(tween)
        return this
    }
    getTweens() {
        return [...this.active]
    }
}

export class FakeLight {
    x = 0
    y = 0
    setPosition(x: number, y: number) {
        this.x = x
        this.y = y
        return this
    }
}

export class FakeLights {
    readonly active = new Set<FakeLight>()
    addLight() {
        const light = new FakeLight()
        this.active.add(light)
        return light
    }
    removeLight(light: FakeLight) {
        this.active.delete(light)
        return this
    }
}

export class FakeCollider {
    constructor(
        private readonly world: FakeWorld,
        readonly object1: unknown,
        readonly object2: unknown,
        readonly callback?: (a: unknown, b: unknown) => void
    ) {}
    destroy() {
        this.world.colliders = this.world.colliders.filter((collider) => collider !== this)
    }
}

export class FakeWorld {
    timeScale = 1
    colliders: FakeCollider[] = []

    /** Simulates Arcade reporting `other` overlapping every collider registered against `group`. */
    overlap(group: unknown, other: unknown) {
        for (const collider of [...this.colliders]) {
            if (collider.object2 === group) collider.callback?.(collider.object1, other)
        }
    }
}

export class FakeTimerEvent {
    removed = false
    constructor(
        public due: number,
        readonly callback: () => void,
        readonly loopDelay?: number
    ) {}
    remove(_dispatch?: boolean) {
        this.removed = true
    }
}

export class FakeClock {
    timeScale = 1
    now = 0
    timers: FakeTimerEvent[] = []

    delayedCall(delay: number, callback: () => void) {
        const timer = new FakeTimerEvent(this.now + delay, callback)
        this.timers.push(timer)
        return timer
    }

    addEvent(config: { delay: number; loop?: boolean; callback: () => void }) {
        const timer = new FakeTimerEvent(this.now + config.delay, config.callback, config.loop ? config.delay : undefined)
        this.timers.push(timer)
        return timer
    }

    get pending() {
        return this.timers.filter((timer) => !timer.removed).length
    }

    advance(scaledDelta: number) {
        this.now += scaledDelta
        for (const timer of [...this.timers]) {
            while (!timer.removed && timer.due <= this.now) {
                if (timer.loopDelay === undefined) timer.removed = true
                else timer.due += Math.max(1, timer.loopDelay)
                timer.callback()
            }
        }
        this.timers = this.timers.filter((timer) => !timer.removed)
    }
}

export class FakeGroup {
    readonly children = new Set<unknown>()
    minions?: FakeGroup
    add(child: unknown) {
        this.children.add(child)
        // Phaser groups drop a member when it is destroyed.
        const emitter = child as Partial<FakeEmitter>
        emitter.once?.("destroy", () => this.children.delete(child))
        return this
    }
    remove(child: unknown) {
        this.children.delete(child)
        return this
    }
    clear(_removeFromScene?: boolean, destroyChild?: boolean) {
        for (const child of [...this.children]) {
            if (destroyChild) (child as FakeSprite).destroy?.()
        }
        this.children.clear()
        return this
    }
    getChildren() {
        return [...this.children]
    }
}

export class FakeScene {
    state = "fighting"
    readonly events = new FakeEmitter()
    readonly tweens = new FakeTweenManager()
    readonly lights = new FakeLights()
    readonly time = new FakeClock()
    readonly world = new FakeWorld()
    readonly perRoundFx = new FakeGroup()
    readonly projectiles = new FakeGroup()
    readonly walls = new FakeGroup()
    readonly displayList = new Set<unknown>()
    private readonly animations = new Set<string>()

    readonly add = {
        existing: (object: unknown) => {
            this.displayList.add(object)
            return object
        },
    }

    readonly anims = {
        exists: (key: string) => this.animations.has(key),
        create: (config: { key: string }) => {
            this.animations.add(config.key)
            return config
        },
    }

    readonly grid = { worldToCell: () => undefined }

    /** Mirrors Game.scheduleRoundCall for units that schedule combat callbacks on their scene. */
    scheduleRoundCall(delayMs: number, callback: () => void) {
        return this.time.delayedCall(delayMs, callback)
    }

    readonly physics = {
        world: this.world,
        add: {
            existing: (object: FakeSprite) => {
                object.body = { velocity: { x: 0, y: 0 }, allowGravity: true, enable: true }
                return object
            },
            overlap: (a: unknown, b: unknown, callback?: (a: unknown, b: unknown) => void) => {
                const collider = new FakeCollider(this.world, a, b, callback)
                this.world.colliders.push(collider)
                return collider
            },
            collider: (a: unknown, b: unknown, callback?: (a: unknown, b: unknown) => void) => {
                const collider = new FakeCollider(this.world, a, b, callback)
                this.world.colliders.push(collider)
                return collider
            },
        },
        velocityFromRotation: (angle: number, speed: number, vector: { x: number; y: number }) => {
            vector.x = Math.cos(angle) * speed
            vector.y = Math.sin(angle) * speed
            return vector
        },
    }

    /** Same combat clock the Game scene owns: per-frame rules read it instead of the raw delta. */
    readonly combatClock = new CombatClock()

    /**
     * Mirrors `Game.setGameSpeed`: the scene clock, tweens and the combat clock speed up;
     * the delta handed to scene listeners stays raw, as in Phaser.
     */
    setGameSpeed(factor: number) {
        this.time.timeScale = factor
        this.tweens.timeScale = factor
        this.world.timeScale = 1 / factor
        this.combatClock.setSpeed(factor)
    }

    /**
     * One frame: the combat clock advances first (Game does it on PRE_UPDATE), scaled timers
     * fire, then scene `update` listeners receive Phaser's raw delta.
     */
    frame(rawDelta: number) {
        this.combatClock.advance(rawDelta)
        this.time.advance(rawDelta * this.time.timeScale)
        this.events.emit("update", this.time.now, rawDelta)
    }

    /** Resource snapshot used to prove that effects give back everything they took. */
    snapshot() {
        return {
            tweens: this.tweens.active.size,
            lights: this.lights.active.size,
            colliders: this.world.colliders.length,
            timers: this.time.pending,
            updateListeners: this.events.listenerCount("update"),
            perRoundFx: this.perRoundFx.children.size,
            projectiles: this.projectiles.children.size,
        }
    }
}

const classCache = new Map<PropertyKey, unknown>()
const fallback: ProxyHandler<Record<PropertyKey, unknown>> = {
    get(target, property) {
        if (property in target) return target[property]
        if (!classCache.has(property)) classCache.set(property, new Proxy(class {}, fallback as ProxyHandler<object>))
        return classCache.get(property)
    },
}

const Phaser = new Proxy(
    {
        Physics: { Arcade: { Sprite: FakeSprite } },
        GameObjects: new Proxy({ Sprite: FakeSprite } as Record<PropertyKey, unknown>, fallback),
        Events: { EventEmitter: FakeEmitter },
        // Same event names Phaser uses, so code and tests share the keys.
        Scenes: new Proxy(
            {
                Events: new Proxy(
                    { PRE_UPDATE: "preupdate", UPDATE: "update", POST_UPDATE: "postupdate", SHUTDOWN: "shutdown", DESTROY: "destroy" } as Record<PropertyKey, unknown>,
                    fallback
                ),
            } as Record<PropertyKey, unknown>,
            fallback
        ),
        Core: new Proxy(
            { Events: new Proxy({ PAUSE: "pause", RESUME: "resume" } as Record<PropertyKey, unknown>, fallback) } as Record<PropertyKey, unknown>,
            fallback
        ),
        Math: {
            FloatBetween: (min: number, max: number) => min + (max - min) / 2,
            Between: (min: number, max: number) => Math.round(min + (max - min) / 2),
            RND: { between: (_min: number, max: number) => max },
            Angle: { Between: (x1: number, y1: number, x2: number, y2: number) => Math.atan2(y2 - y1, x2 - x1) },
            Distance: { Between: (x1: number, y1: number, x2: number, y2: number) => Math.hypot(x2 - x1, y2 - y1) },
        },
    } as Record<PropertyKey, unknown>,
    fallback
) as any

;(globalThis as { Phaser?: unknown }).Phaser = Phaser

export const fakePhaserModule = {
    default: Phaser,
    Events: Phaser.Events,
    Scene: Phaser.Scene,
    Math: Phaser.Math,
    GameObjects: Phaser.GameObjects,
    Physics: Phaser.Physics,
}
