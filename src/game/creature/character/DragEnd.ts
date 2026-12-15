// How a board drag ended. A cancelled gesture (pointer/touch cancel, window blur, tab hidden)
// must never commit anything: no bench store, no snap, no item transfer.

const CANCEL_EVENT_TYPES = new Set(["pointercancel", "touchcancel", "mousecancel", "blur", "visibilitychange"])

export interface DragEndPayload {
    id: string
    clientX: number
    clientY: number
    cancelled?: boolean
}

/** End of a bench (UI) drag; `cancelled` means the gesture was not a voluntary release. */
export interface UiDragEndPayload {
    clientX: number
    clientY: number
    cancelled?: boolean
}

/** True only for event types that explicitly mean "cancelled". */
export function isCancelEventType(type?: string): boolean {
    return Boolean(type && CANCEL_EVENT_TYPES.has(type))
}

/** Window-level drag end: a missing event means the drag was aborted programmatically (e.g. tab hidden). */
export function isCancelledDragEvent(event?: { type?: string } | null): boolean {
    if (!event?.type) return true
    return isCancelEventType(event.type)
}

/** Bench bridge decision: only a real release inside the bench area stores the unit. */
export function benchBridgeEvent({ inside, cancelled }: { inside: boolean; cancelled?: boolean }): "bench-drop" | "bench-cancel" {
    return inside && !cancelled ? "bench-drop" : "bench-cancel"
}
