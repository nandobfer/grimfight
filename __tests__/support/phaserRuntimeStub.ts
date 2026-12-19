import { EventEmitter } from "node:events"

/**
 * Minimal Phaser runtime for Node tests that need real game classes (Creature,
 * Character, Monster, items, Game scene methods) without booting the engine.
 *
 * - Known classes (Sprite, Group, EventEmitter, Vector2) keep the state the game
 *   logic reads back (position, active, depth, children, events).
 * - Everything else is a permissive no-op: any missing member is a callable,
 *   chainable stub, so rendering, physics and FX calls do nothing.
 */

type AnyRecord = Record<PropertyKey, unknown>

const skippedKeys = new Set<PropertyKey>(["then", "toJSON", "asymmetricMatch", "$$typeof", "nodeType", "tagName"])

export function deepNoop(): unknown {
    const store: AnyRecord = {}
    const target = function () {}
    return new Proxy(target, {
        get(_target, key) {
            if (typeof key === "symbol" || skippedKeys.has(key)) return undefined
            if (key in store) return store[key]
            if (key === "prototype") return target.prototype
            return deepNoop()
        },
        set(_target, key, value) {
            store[key] = value
            return true
        },
        apply() {
            return deepNoop()
        },
        construct() {
            return deepNoop() as object
        },
    })
}

/** Wraps an object so that members it does not define behave as no-op stubs. */
export function permissive<T extends object>(target: T): T {
    return new Proxy(target, {
        get(object, key, receiver) {
            if (typeof key === "symbol" || key in object) return Reflect.get(object, key, receiver)
            if (skippedKeys.has(key)) return undefined
            return deepNoop()
        },
    })
}

class StubBase extends EventEmitter {
    constructor(...args: unknown[]) {
        super()
        const [scene] = args
        if (scene && typeof scene === "object") (this as AnyRecord).scene = scene
        return permissive(this)
    }

    /** Phaser's `off(event)` without a listener removes every listener of that event. */
    override off(event: string | symbol, listener?: (...args: unknown[]) => void): this {
        if (!listener) return this.removeAllListeners(event)
        return super.off(event, listener)
    }
}

class StubSprite extends StubBase {
    x: number
    y: number
    depth = 0
    rotation = 0
    scale = 1
    active = true
    visible = true
    alpha = 1
    tint = 0xffffff
    setTint(value: number) {
        this.tint = value
        return this
    }
    texture = { key: "" }
    // Frame and body geometry read by placement helpers (spawn clamping, avoidance radius).
    originX = 0.5
    originY = 0.5
    displayOriginX = 32
    displayOriginY = 32
    width = 64
    height = 64
    body = permissive({ enable: true, velocity: { x: 0, y: 0 }, stop() {}, pushable: true, width: 32, height: 32, sourceWidth: 32, sourceHeight: 32, offset: { x: 16, y: 16 } })

    constructor(scene: unknown, x = 0, y = 0) {
        super(scene)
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
    setAlpha(value: number) {
        this.alpha = value
        return this
    }
    setDepth(value: number) {
        this.depth = value
        return this
    }
    get scaleX() {
        return this.scale
    }
    setOrigin(x: number, y = x) {
        this.originX = x
        this.originY = y
        this.displayOriginX = this.width * x
        this.displayOriginY = this.height * y
        return this
    }
    setCircle(radius: number, x = 0, y = 0) {
        this.body.sourceWidth = this.body.sourceHeight = radius * 2
        this.body.offset = { x, y }
        return this
    }
    get scaleY() {
        return this.scale
    }
    setScale(value: number) {
        this.scale = value
        return this
    }
    setRotation(value: number) {
        this.rotation = value
        return this
    }
    setPosition(x: number, y: number) {
        this.x = x
        this.y = y
        return this
    }
    setVelocity(x: number, y: number) {
        this.body.velocity = { x, y }
        return this
    }
    clearFX() {
        return this
    }
    /** Phaser's Sprite.preUpdate advances its animation; subclasses call it through `super`. */
    preUpdate(_time: number, _delta: number) {}
    destroy() {
        this.emit("destroy", this)
        this.active = false
        this.removeAllListeners()
    }
}

/** Image keeps the numeric state FX tweens read and write (e.g. Creature.onDieFx fades its blood pool in). */
class StubImage extends StubSprite {
    alpha = 1

    setAlpha(value: number) {
        this.alpha = value
        return this
    }
}

class StubGroup extends StubBase {
    private children: unknown[] = []
    runChildUpdate = false

    getChildren() {
        return [...this.children]
    }
    add(child: unknown) {
        if (!this.children.includes(child)) this.children.push(child)
        return this
    }
    remove(child: { destroy(): void }, _removeFromScene = false, destroyChild = false) {
        if (!this.contains(child)) return this
        this.children = this.children.filter((item) => item !== child)
        if (destroyChild) child.destroy()
        return this
    }
    contains(child: unknown) {
        return this.children.includes(child)
    }
    clear() {
        this.children = []
        return this
    }
    getLength() {
        return this.children.length
    }
    /** Phaser 3.90 Group.preUpdate: active children update with the time and delta the group receives. */
    preUpdate(time: number, delta: number) {
        if (!this.runChildUpdate || this.children.length === 0) return
        for (const item of this.children.slice() as { active: boolean; update(time: number, delta: number): void }[]) {
            if (item.active) item.update(time, delta)
        }
    }
}

class StubVector2 {
    constructor(public x = 0, public y = 0) {}
}

const between = (min: number, max: number) => (min + max) / 2

const knownMembers: Record<string, unknown> = {
    "Physics.Arcade.Sprite": StubSprite,
    "GameObjects.Sprite": StubSprite,
    "GameObjects.Graphics": StubSprite,
    "GameObjects.Image": StubImage,
    "GameObjects.Group": StubGroup,
    "Events.EventEmitter": EventEmitter,
    Math: {
        Vector2: StubVector2,
        Between: (min: number, max: number) => Math.round(between(min, max)),
        FloatBetween: between,
        Linear: (from: number, to: number, amount: number) => from + (to - from) * amount,
        RND: {
            pick: <T>(array: T[]) => array[0],
            weightedPick: <T>(array: T[]) => array[0],
        },
        Clamp: (value: number, min: number, max: number) => Math.max(min, Math.min(max, value)),
        RadToDeg: (value: number) => (value * 180) / Math.PI,
        DegToRad: (value: number) => (value * Math.PI) / 180,
        Distance: { Between: (x: number, y: number, tx: number, ty: number) => Math.hypot(tx - x, ty - y) },
        Angle: { Between: (x: number, y: number, tx: number, ty: number) => Math.atan2(ty - y, tx - x) },
    },
    "Utils.String.UUID": () => `uuid-${Math.random().toString(36).slice(2)}`,
    BlendModes: { ADD: 1, NORMAL: 0, MULTIPLY: 2, SCREEN: 3 },
    // Event-name constants: Phaser's values are the key lowercased without underscores
    // (PRE_UPDATE -> "preupdate", PAUSE -> "pause"), so real emitters can use them.
    "Scenes.Events": eventNames(),
    "Core.Events": eventNames(),
}

function eventNames(): unknown {
    return new Proxy(
        {},
        {
            get: (_target, key) => (typeof key === "symbol" || skippedKeys.has(key) ? undefined : String(key).toLowerCase().replace(/_/g, "")),
        }
    )
}

function namespace(path: string): unknown {
    const known = knownMembers[path]
    if (known) return known

    const cache = new Map<PropertyKey, unknown>()
    class Stub extends StubBase {}
    return new Proxy(Stub, {
        get(target, key, receiver) {
            if (typeof key === "symbol" || key === "prototype" || key === "name" || key === "length") return Reflect.get(target, key, receiver)
            if (skippedKeys.has(key)) return undefined
            if (!cache.has(key)) cache.set(key, namespace(path ? `${path}.${String(key)}` : String(key)))
            return cache.get(key)
        },
        apply() {
            return deepNoop()
        },
    })
}

export function createPhaserRuntimeStub(): AnyRecord {
    return namespace("") as AnyRecord
}
