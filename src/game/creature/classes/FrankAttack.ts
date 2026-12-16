/**
 * Frank's attack on his legacy LPC sheet (GRI-60): both attacks play the thrust row and land later
 * than the LPC default. Dependency-free: the class, the offline atlas exporter (timing reference),
 * the inventory and the asset preview read the same row.
 */
import { LPC_SPRITESHEET_THRUST_ROW, type LpcAttackRow } from "../visual/LpcSpritesheetLayout.ts"

export const FRANK_ATTACK_ROW: LpcAttackRow = { ...LPC_SPRITESHEET_THRUST_ROW, impactFrame: 6 }
