type Listener = (...args: never[]) => void

export interface AuraListenerTarget {
    eventHandlers: Record<string, Function>
    on(event: string, handler: Listener): unknown
    off(event: string, handler: Listener): unknown
    once(event: string, handler: Listener): unknown
}

const destroyKey = (key: string) => `${key}:destroy`

/**
 * Registers exactly one listener per (creature, key): re-binding replaces the previous
 * listener instead of stacking it, and a single destroy hook releases it.
 */
export function bindAuraListener(target: AuraListenerTarget, key: string, event: string, handler: Listener) {
    unbindAuraListener(target, key, event)

    const onDestroy = () => unbindAuraListener(target, key, event)

    target.eventHandlers[key] = handler
    target.eventHandlers[destroyKey(key)] = onDestroy
    target.on(event, handler)
    target.once("destroy", onDestroy)
}

export function unbindAuraListener(target: AuraListenerTarget, key: string, event: string) {
    const handler = target.eventHandlers[key] as Listener | undefined
    if (handler) {
        target.off(event, handler)
        delete target.eventHandlers[key]
    }

    const onDestroy = target.eventHandlers[destroyKey(key)] as Listener | undefined
    if (onDestroy) {
        target.off("destroy", onDestroy)
        delete target.eventHandlers[destroyKey(key)]
    }
}
