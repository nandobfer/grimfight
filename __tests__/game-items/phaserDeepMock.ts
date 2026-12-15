// Phaser double able to load real game modules (item classes, the registry and
// `Creature`) in Node. Every unknown member resolves to a constructible stub, so
// `class X extends Phaser.GameObjects.Sprite` and module-level references work,
// while the members the tests rely on (`Math.Clamp`, `Events.EventEmitter`,
// `Geom.Rectangle`) come from the regular `createPhaserMock()` double.

import { createPhaserMock } from "./inventoryBagDoubles"

type Bag = Record<PropertyKey, unknown>

function isRecord(value: unknown): value is Bag {
    return (typeof value === "object" || typeof value === "function") && value !== null
}

function stub(base?: Bag): unknown {
    const children = new Map<PropertyKey, unknown>()
    const target = function PhaserStub() {}

    return new Proxy(target, {
        get(stubTarget, prop) {
            if (prop === "prototype") return stubTarget.prototype
            if (typeof prop === "symbol" || prop === "then") return undefined

            const real = base?.[prop]
            if (real !== undefined && !(isRecord(real) && typeof real === "object")) return real
            if (!children.has(prop)) children.set(prop, stub(isRecord(real) ? real : undefined))

            return children.get(prop)
        },
        construct(_stubTarget, _args, newTarget) {
            return Reflect.construct(function PhaserInstance() {}, [], newTarget)
        },
        apply() {
            return undefined
        },
    })
}

export function createDeepPhaserMock() {
    const known = createPhaserMock() as unknown as Bag
    const root = stub(known.default as Bag)

    return { ...known, default: root, Events: (known.default as Bag).Events, Scene: (root as Bag).Scene, GameObjects: (root as Bag).GameObjects }
}
