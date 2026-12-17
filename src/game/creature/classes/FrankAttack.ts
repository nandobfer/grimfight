/**
 * Frank's attack on his legacy LPC sheet (GRI-60): both attacks play the thrust row and land later
 * than the LPC default. Dependency-free: the class, the offline atlas exporter (timing reference),
 * the inventory and the asset preview read the same row.
 */
import { lpcSpritesheetAnimation, type LpcAttackRow, type LpcAttackRows } from "../visual/LpcSpritesheetLayout.ts"

const THRUST = lpcSpritesheetAnimation("attacking1")

/** The thrust row, landing on its sixth frame. */
export const FRANK_ATTACK_ROW: LpcAttackRow = { startingFrame: THRUST.startingFrame, usedFramesPerRow: THRUST.usedFramesPerRow, impactFrame: 6 }

/** Both of Frank's attacks play it (`attacking1` and `attacking2` only differ in the atlas). */
export const FRANK_ATTACK_ROWS: LpcAttackRows = { attacking1: FRANK_ATTACK_ROW, attacking2: FRANK_ATTACK_ROW }
