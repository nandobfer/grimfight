// src/game/systems/Items/ItemDragSession.ts
//
// Phaser-free state of a single item drag gesture. A gesture only counts when it
// started while the player could rearrange items, and it is cancelled when the
// combat starts before the pointer is released.

import type { GameState } from "../../scenes/Game"
import { canPlayerRearrangeItems } from "./ItemTransfer"

/** `commit` applies the drop, `cancel` restores the item, `ignore` does nothing. */
export type ItemDragOutcome = "commit" | "cancel" | "ignore"

export class ItemDragSession {
    private active = false

    get isActive(): boolean {
        return this.active
    }

    /** Starts the gesture; returns false when items cannot be rearranged now. */
    begin(state: GameState): boolean {
        this.active = canPlayerRearrangeItems(state)
        return this.active
    }

    /** Aborts an ongoing gesture; returns true when there was one. */
    cancel(): boolean {
        const wasActive = this.active
        this.active = false
        return wasActive
    }

    /**
     * Ends the gesture, re-checking the state at the moment of the drop. A pointer
     * cancelled by the system (`canceled`) restores the item instead of dropping it.
     */
    finish(state: GameState, canceled = false): ItemDragOutcome {
        if (!this.active) return "ignore"

        this.active = false
        if (canceled) return "cancel"
        return canPlayerRearrangeItems(state) ? "commit" : "cancel"
    }
}
