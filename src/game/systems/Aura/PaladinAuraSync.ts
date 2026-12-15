export type PaladinPlacement = "front" | "middle" | "back"

export type PaladinAuraSyncDecision = { kind: "keep" } | { kind: "activate"; placement: PaladinPlacement } | { kind: "remove" }

export interface PaladinAuraSyncInput {
    /** Row band of the confirmed board cell, or null when the paladin has no confirmed cell. */
    placement: PaladinPlacement | null
    /** Row band of the aura currently owned by the paladin, or null when it has none. */
    activePlacement: PaladinPlacement | null
    /** Whether the owned aura is registered in the paladin's current team. */
    registeredInTeam: boolean
    state: "idle" | "fighting"
}

/**
 * Resolves the row band from the confirmed board cell only (where the unit was dropped),
 * never from its position while moving in combat.
 */
export function confirmedPlacement(
    boardX: number,
    boardY: number,
    resolveBand: (boardX: number, boardY: number) => PaladinPlacement | null
): PaladinPlacement | null {
    if (!(boardX > 0 && boardY > 0)) return null
    return resolveBand(boardX, boardY)
}

/**
 * Idempotent decision for a placement-based team aura. Syncing again on the same row keeps
 * the aura untouched (no new aura, no visual announcement, no stat refresh); the confirmed
 * aura never changes while fighting.
 */
export function resolvePaladinAuraSync(input: PaladinAuraSyncInput): PaladinAuraSyncDecision {
    const { placement, activePlacement, registeredInTeam, state } = input
    const hasAura = activePlacement !== null && registeredInTeam

    if (state === "fighting" && hasAura) return { kind: "keep" }

    if (placement === null) {
        return activePlacement !== null ? { kind: "remove" } : { kind: "keep" }
    }

    if (hasAura && activePlacement === placement) return { kind: "keep" }

    return { kind: "activate", placement }
}

/**
 * Where an announcement FX is anchored: the unit's confirmed board cell when it has one
 * (sprites may not be positioned yet while a team is being assembled), else its sprite position.
 */
export function announcementAnchor(unit: { x: number; y: number; boardX: number; boardY: number }) {
    if (unit.boardX > 0 && unit.boardY > 0) return { x: unit.boardX, y: unit.boardY }
    return { x: unit.x, y: unit.y }
}
