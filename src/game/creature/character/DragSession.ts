// Phaser-free state of one board drag, so the rules below can be tested without a scene.
// A drag only exists while it was started in `idle`; once cancelled or ended it is gone,
// and later pointer/Phaser events commit nothing.

export interface DragSessionHost {
    /** True while the scene is preparing (drag and drop allowed). */
    isIdle(): boolean
    /** Clears drag feedback: item visibility, overlays, glows, global listeners, depth. */
    clearFeedback(): void
    /** Makes the unit visible again and re-enables its body (the bench hover hides both). */
    restorePresence(): void
    /** Moves the sprite and body back to the confirmed board cell. */
    returnToBoard(): void
    /** Tells the overlay the gesture ended as cancelled. */
    notifyCancelled(): void
}

/** What the Phaser dragend may do. */
export type DragEndOutcome = "ignore" | "abort" | "revert" | "drop"

export class DragSession {
    private active = false

    constructor(private readonly host: DragSessionHost) {}

    get isActive() {
        return this.active
    }

    start(): boolean {
        if (!this.host.isIdle()) return false
        this.active = true
        return true
    }

    /** Pointer moves only follow an active drag during preparation. */
    canMove(): boolean {
        return this.active && this.host.isIdle()
    }

    /**
     * Ends the drag as cancelled (blur, pointer cancel, phase change). Feedback is always
     * cleared; the unit only returns to its cell during preparation, never mid-combat,
     * where the round owns its position.
     */
    cancel({ notify }: { notify: boolean }) {
        if (!this.active) return
        this.active = false
        if (notify) this.host.notifyCancelled()
        this.host.clearFeedback()
        this.host.restorePresence()
        if (this.host.isIdle()) this.host.returnToBoard()
    }

    /** Phaser dragend: decides whether the drop may be committed. */
    end({ cancelled }: { cancelled: boolean }): DragEndOutcome {
        if (!this.active) return "ignore"
        this.active = false
        this.host.clearFeedback()
        if (!this.host.isIdle()) return "abort"
        if (cancelled) {
            this.host.returnToBoard()
            return "revert"
        }
        return "drop"
    }

    /** The unit is gone: nothing may run for this drag anymore. */
    dispose() {
        this.active = false
    }
}
