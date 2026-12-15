import { consumePeriodicTicks } from "../../tools/PeriodicTicks"

export type RokmoraConstellation = "archer" | "dragon" | "chalice"

export const ROKMORA_CONSTELLATIONS: RokmoraConstellation[] = ["archer", "dragon", "chalice"]
export const ROKMORA_CONSTELLATION_DURATION_MS = 3000
export const ROKMORA_CHALICE_TICK_MS = 1000
export const ROKMORA_ARCHER_STAR_DELAY_MS = 300

export function getNextRokmoraConstellation(current: RokmoraConstellation): RokmoraConstellation {
    const currentIndex = ROKMORA_CONSTELLATIONS.indexOf(current)
    return ROKMORA_CONSTELLATIONS[(currentIndex + 1) % ROKMORA_CONSTELLATIONS.length]
}

export interface RokmoraCycleState {
    constellation: RokmoraConstellation
    /** Time spent in the current constellation. */
    constellationElapsedMs: number
    /** Time since the last Chalice pulse (only advances while the Chalice is active). */
    chaliceElapsedMs: number
}

export type RokmoraCycleEvent = { type: "chalice-pulse" } | { type: "advance"; constellation: RokmoraConstellation }

const ROKMORA_BOUNDARY_EPSILON_MS = 1e-6

/**
 * Advances the constellation cycle by one frame of combat time, splitting the frame at
 * every constellation boundary: each constellation only receives the part of the frame
 * that belongs to it, so the result does not depend on frame size or game speed.
 *
 * Ordering at a boundary: a Chalice pulse that falls exactly on the instant the Chalice
 * ends is not delivered; the switch wins. The Chalice therefore pulses at every whole
 * tick strictly inside its duration. Chalice pulses are only produced when
 * `pulsesEnabled` (combat), but the cycle itself advances either way.
 */
export function stepRokmoraConstellations(
    state: RokmoraCycleState,
    deltaMs: number,
    pulsesEnabled: boolean,
    durationMs = ROKMORA_CONSTELLATION_DURATION_MS,
    chaliceTickMs = ROKMORA_CHALICE_TICK_MS
): { state: RokmoraCycleState; events: RokmoraCycleEvent[] } {
    const next = { ...state }
    const events: RokmoraCycleEvent[] = []
    let remaining = Number.isFinite(deltaMs) && deltaMs > 0 ? deltaMs : 0

    if (!(durationMs > 0)) return { state: next, events }

    while (remaining > 0) {
        const untilBoundary = Math.max(0, durationMs - next.constellationElapsedMs)
        const slice = Math.min(remaining, untilBoundary)
        const reachesBoundary = remaining + ROKMORA_BOUNDARY_EPSILON_MS >= untilBoundary

        if (next.constellation === "chalice" && pulsesEnabled && chaliceTickMs > 0) {
            let { ticks, remainderMs } = consumePeriodicTicks(next.chaliceElapsedMs, slice, chaliceTickMs)
            // The pulse that coincides with the end of the Chalice belongs to the switch.
            if (reachesBoundary && ticks > 0 && remainderMs <= ROKMORA_BOUNDARY_EPSILON_MS) ticks--
            for (let pulse = 0; pulse < ticks; pulse++) events.push({ type: "chalice-pulse" })
            next.chaliceElapsedMs = remainderMs
        }

        next.constellationElapsedMs += slice
        remaining -= slice

        if (reachesBoundary) {
            remaining = Math.max(0, remaining - Math.max(0, untilBoundary - slice))
            next.constellation = getNextRokmoraConstellation(next.constellation)
            next.constellationElapsedMs = 0
            next.chaliceElapsedMs = 0
            events.push({ type: "advance", constellation: next.constellation })
        }
    }

    return { state: next, events }
}

export function calculateRokmoraArcherDamage(maxHealth: number, abilityPower: number) {
    return maxHealth * 0.1 + abilityPower * 0.5
}

export function calculateRokmoraDragonShield(incomingDamage: number, armor: number) {
    return incomingDamage * (Math.max(0, armor) / 100)
}

export function calculateRokmoraChaliceHealingPool(maxHealth: number) {
    return maxHealth * 0.1
}

export function calculateRokmoraChaliceHealingPerAlly(maxHealth: number, woundedAllies: number) {
    if (woundedAllies <= 0) return 0

    return calculateRokmoraChaliceHealingPool(maxHealth) / woundedAllies
}
