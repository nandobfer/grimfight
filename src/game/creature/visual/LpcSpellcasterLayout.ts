/**
 * Animation contract of the LPC spellcasters (Megumin, GRI-50): a single attack from the spellcast
 * row and a casting loop from the shoot row, instead of the two LPC attacks. Dependency-free, so the
 * class (`Mage.extractAttackingAnimation`), the asset preview and the offline atlas exporter
 * (scripts/, Node) read the same rows, cadence and impact frame.
 */
import { LPC_SPRITESHEET_SHOOT_ANIMATION, lpcSpritesheetFrameRate, type LpcAttackRow, type LpcAttackRows, type LpcLoopRow } from "./LpcSpritesheetLayout.ts"

/** The spellcast row the class plays as its only attack, landing on its last frame. */
export const LPC_SPELLCASTER_ATTACK: LpcAttackRow = { startingFrame: 1, usedFramesPerRow: 6, impactFrame: 6 }

/** Both atlas attacks replace that one attack: they are the rows the legacy visual attacks with. */
export const LPC_SPELLCASTER_ATTACK_ROWS: LpcAttackRows = {
    attacking1: LPC_SPELLCASTER_ATTACK,
    attacking2: LPC_SPELLCASTER_ATTACK,
}

/** The shoot row, extracted as `casting`. */
export const LPC_SPELLCASTER_CASTING: LpcLoopRow = { startingFrame: LPC_SPRITESHEET_SHOOT_ANIMATION.startingFrame, usedFramesPerRow: LPC_SPRITESHEET_SHOOT_ANIMATION.usedFramesPerRow }

export const LPC_SPELLCASTER_ANIMATIONS = {
    attacking: LPC_SPELLCASTER_ATTACK,
    casting: LPC_SPELLCASTER_CASTING,
} as const

/** Seconds one loop of a legacy row lasts at the rate `CreatureAnimator` gives it. */
export function lpcRowCycleSeconds(row: { usedFramesPerRow: number }): number {
    return row.usedFramesPerRow / lpcSpritesheetFrameRate(row.usedFramesPerRow)
}
