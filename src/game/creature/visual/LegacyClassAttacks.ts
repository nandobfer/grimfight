/**
 * Single attack a character class plays on its legacy LPC sheet instead of the layout's two attack
 * rows (GRI-61). Dependency-free (types only), so the class, the atlas exporter and the asset
 * preview read the same row.
 *
 * The exporter and the preview use the shared LPC attack-row contract (`LpcAttackRows`, the one the
 * Demonic shooting row uses): the single row stands for both `attacking1` and `attacking2`, so both
 * rig attacks land at its impact moment and the preview shows it on both legacy attack rows.
 */
import type { LpcAttackRow, LpcAttackRows } from "./LpcSpritesheetLayout"

/** Animation key the class creates and plays on its legacy sheet. */
export const LEGACY_CLASS_ATTACK_ACTION = "attacking"

/** Reno's Frozen Fingers punch: the LPC thrust row with a later impact than the default. */
export const RENO_LEGACY_ATTACK: LpcAttackRow = { startingFrame: 52, usedFramesPerRow: 8, impactFrame: 6 }

/** Reno's single legacy attack for both atlas attacks (exporter timing, `meta.legacy.attacks`, preview). */
export const RENO_LEGACY_ATTACK_ROWS: LpcAttackRows = { attacking1: RENO_LEGACY_ATTACK, attacking2: RENO_LEGACY_ATTACK }
