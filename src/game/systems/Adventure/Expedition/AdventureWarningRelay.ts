import type { Strike } from "./AdventureStrike"

/**
 * Hands the encounter's current danger to the formation's evasion. Species warnings appear
 * and vanish in the creatures' own update, so the relay compares with the warning it last
 * delivered, never with a reading taken around the rotation tick.
 */
export class AdventureWarningRelay {
    private delivered?: Strike
    constructor(private readonly warn: (strike?: Strike) => void) {}
    /** Delivers `danger` when it differs from the last one delivered (or always, when forced). */
    deliver(danger: Strike | undefined, force = false) {
        if (!force && danger === this.delivered) return false
        this.delivered = danger
        this.warn(danger)
        return true
    }
    silence() {
        this.delivered = undefined
        this.warn(undefined)
    }
}
