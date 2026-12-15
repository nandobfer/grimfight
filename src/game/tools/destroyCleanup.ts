type Listener = (...args: never[]) => void

export interface DestroyCleanupTarget {
    eventHandlers: Record<string, Function>
    once(event: string, handler: Listener): unknown
    off(event: string, handler: Listener): unknown
}

const slotOf = (key: string) => `${key}:destroy`

/**
 * Registers `cleanup` to run when `target` is destroyed, keeping a single hook per key:
 * re-registering (items and traits are reapplied on every stat refresh) replaces the
 * previous hook instead of stacking another `once("destroy")` listener.
 */
export function bindDestroyCleanup(target: DestroyCleanupTarget, key: string, cleanup: () => void) {
    const slot = slotOf(key)
    const previous = target.eventHandlers[slot] as Listener | undefined
    if (previous) target.off("destroy", previous)

    const onDestroy = () => {
        if (target.eventHandlers[slot] === onDestroy) delete target.eventHandlers[slot]
        cleanup()
    }

    target.eventHandlers[slot] = onDestroy
    target.once("destroy", onDestroy)
}
