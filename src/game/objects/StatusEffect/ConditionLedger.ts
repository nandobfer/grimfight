interface ConditionEntry {
    owner: object
    value: unknown
}

interface AttributeLayers {
    base: unknown
    stack: ConditionEntry[]
}

/**
 * Tracks every active condition that overrides an attribute, without Phaser.
 *
 * - The base value is captured when the first condition touches the attribute.
 * - The attribute always shows the value of the most recently applied condition still active.
 * - Releasing a condition below the top keeps the current value; releasing the top one exposes
 *   the next layer; releasing the last one hands back the base value and forgets the attribute.
 */
export class ConditionLedger<K extends PropertyKey = PropertyKey> {
    private readonly layers = new Map<K, AttributeLayers>()

    /** Registers `owner` on top of the attribute and returns the value the attribute must show. */
    apply(owner: object, key: K, currentValue: unknown, value: unknown): unknown {
        let layers = this.layers.get(key)
        if (!layers) {
            layers = { base: currentValue, stack: [] }
            this.layers.set(key, layers)
        }

        const index = layers.stack.findIndex((entry) => entry.owner === owner)
        if (index >= 0) layers.stack.splice(index, 1)
        layers.stack.push({ owner, value })

        return value
    }

    /**
     * Removes `owner` from the attribute. Returns `{ value }` with the value the attribute must
     * show from now on, or `undefined` when the owner had no layer on it (nothing to change).
     */
    release(owner: object, key: K): { value: unknown } | undefined {
        const layers = this.layers.get(key)
        if (!layers) return undefined

        const index = layers.stack.findIndex((entry) => entry.owner === owner)
        if (index < 0) return undefined

        layers.stack.splice(index, 1)

        if (layers.stack.length === 0) {
            this.layers.delete(key)
            return { value: layers.base }
        }

        return { value: layers.stack[layers.stack.length - 1].value }
    }

    has(key: K) {
        return this.layers.has(key)
    }

    get size() {
        return this.layers.size
    }

    clear() {
        this.layers.clear()
    }
}
