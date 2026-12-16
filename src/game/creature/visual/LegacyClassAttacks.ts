/**
 * Attack contracts of character classes that, on their legacy LPC sheet, play a single attack of
 * their own instead of the layout's `attacking1`/`attacking2` rows (GRI-61). Dependency-free so the
 * class, the offline atlas exporter (its timing reference and inventory) and the asset preview read
 * the same row, frame count and impact frame.
 *
 * With a rig atlas the class plays the standard `attacking1`/`attacking2` like the other creatures,
 * and both land at the moment this attack landed on the legacy sheet.
 */

export interface LegacyClassAttack {
    /** Animation key the class plays on its legacy sheet. */
    action: "attacking"
    /** First frame of the `up` row (rows go up > left > down > right). */
    startingFrame: number
    usedFramesPerRow: number
    /** Frame (1-based) on which the attack lands. */
    impactFrame: number
}

/** Reno's Frozen Fingers punch: the LPC thrust row with a later impact than the default. */
export const RENO_LEGACY_ATTACK: LegacyClassAttack = {
    action: "attacking",
    startingFrame: 52,
    usedFramesPerRow: 8,
    impactFrame: 6,
}

const LEGACY_CLASS_ATTACKS: Readonly<Record<string, LegacyClassAttack>> = {
    reno: RENO_LEGACY_ATTACK,
}

/** The legacy single attack of a class, if it has one. */
export function legacyClassAttack(name: string): LegacyClassAttack | undefined {
    return LEGACY_CLASS_ATTACKS[name]
}

/** Fraction of the attack elapsed when its impact frame starts (attacks play at `frames × attack speed`). */
export function legacyClassAttackImpactFraction(attack: LegacyClassAttack): number {
    return (attack.impactFrame - 1) / attack.usedFramesPerRow
}
