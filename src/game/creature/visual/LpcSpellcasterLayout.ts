/**
 * Animation contract of the LPC spellcasters (Megumin, GRI-50): a single attack from the spellcast
 * row and a casting loop from the shoot row, instead of the two LPC attacks. Dependency-free, so the
 * class (`Mage.extractAttackingAnimation`), the asset preview and the offline atlas exporter
 * (scripts/, Node) read the same rows, cadence and impact frame.
 */
import { lpcSpritesheetFrameRate } from "./LpcSpritesheetLayout.ts"

/** One action of a legacy LPC sheet: its first frame (`up` row) and frame count per row. */
export interface LegacyAnimationRow {
    startingFrame: number
    usedFramesPerRow: number
    /** 1-based frame on which the attack lands (attacks only). */
    impactFrame?: number
}

/** Actions a rig atlas can map back to a legacy row (the preview and the inventory read them). */
export type LegacyRowAction = "idle" | "walking" | "attacking1" | "attacking2" | "casting"

export type LegacyAnimationRows = Partial<Readonly<Record<LegacyRowAction, LegacyAnimationRow>>>

export const LPC_SPELLCASTER_ATTACK = { startingFrame: 1, usedFramesPerRow: 6, impactFrame: 6 } as const
export const LPC_SPELLCASTER_CASTING: LegacyAnimationRow = { startingFrame: 208, usedFramesPerRow: 13 }

export const LPC_SPELLCASTER_ANIMATIONS = {
    attacking: LPC_SPELLCASTER_ATTACK,
    casting: LPC_SPELLCASTER_CASTING,
} as const

/**
 * Rows the legacy spellcaster plays for each atlas action: both atlas attacks replace the one
 * spellcast attack, and the casting loop replaces the shoot row. Idle and walking keep the LPC rows.
 */
export const LPC_SPELLCASTER_LEGACY_ROWS: LegacyAnimationRows = {
    attacking1: LPC_SPELLCASTER_ATTACK,
    attacking2: LPC_SPELLCASTER_ATTACK,
    casting: LPC_SPELLCASTER_CASTING,
}

/** Seconds one loop of a legacy row lasts at the rate `CreatureAnimator` gives it. */
export function legacyRowCycleSeconds(row: LegacyAnimationRow): number {
    return row.usedFramesPerRow / lpcSpritesheetFrameRate(row.usedFramesPerRow)
}

/** Fraction of a legacy attack elapsed when its impact frame starts (attacks play at `frames × attack speed`). */
export function legacyRowImpactFraction(row: LegacyAnimationRow): number {
    if (row.impactFrame === undefined) throw new Error("This legacy row lands no attack")
    return (row.impactFrame - 1) / row.usedFramesPerRow
}
