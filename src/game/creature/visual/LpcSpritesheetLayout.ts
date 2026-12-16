/**
 * Layout of the legacy LPC creature spritesheets (13 frames of 64x64 per row, rows up > left >
 * down > right), used by `SpritesheetCreatureVisualDefinition` and the default creature animations.
 * Dependency-free so the game, the asset preview and the offline atlas exporter (scripts/, Node)
 * read the same frame counts, cadence and attack impact frames.
 */

export const LPC_SPRITESHEET_FRAME_SIZE = 64
export const LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW = 13

/** Actions an LPC sheet provides. There is no `casting` row: the legacy LPC creatures never play one. */
export const LPC_SPRITESHEET_ANIMATIONS = [
    { key: "idle", startingFrame: 286, usedFramesPerRow: 2 },
    { key: "walking", startingFrame: 104, usedFramesPerRow: 9 },
    { key: "attacking1", startingFrame: 52, usedFramesPerRow: 8 },
    { key: "attacking2", startingFrame: 156, usedFramesPerRow: 6 },
] as const

export type LpcSpritesheetAnimationKey = (typeof LPC_SPRITESHEET_ANIMATIONS)[number]["key"]

/**
 * Impact frame (1-based) of both LPC attacks: they set no impact frame of their own, so they land on
 * the creature default (`Creature.attackAnimationImpactFrame`) unless a subclass changes it.
 */
export const LPC_SPRITESHEET_DEFAULT_IMPACT_FRAME = 5

export const LPC_SPRITESHEET_IMPACT_FRAMES: Readonly<Record<"attacking1" | "attacking2", number>> = {
    attacking1: LPC_SPRITESHEET_DEFAULT_IMPACT_FRAME,
    attacking2: LPC_SPRITESHEET_DEFAULT_IMPACT_FRAME,
}

export function lpcSpritesheetAnimation(key: LpcSpritesheetAnimationKey): (typeof LPC_SPRITESHEET_ANIMATIONS)[number] {
    const animation = LPC_SPRITESHEET_ANIMATIONS.find((entry) => entry.key === key)
    if (!animation) throw new Error(`Unknown LPC spritesheet animation "${key}"`)
    return animation
}

/** Default playback rate `CreatureAnimator.extractFromSpritesheet` gives a row of `usedFramesPerRow` frames. */
export function lpcSpritesheetFrameRate(usedFramesPerRow: number): number {
    return usedFramesPerRow + 1
}

/** Seconds one loop of an LPC animation lasts at its default rate. */
export function lpcSpritesheetCycleSeconds(key: LpcSpritesheetAnimationKey): number {
    const animation = lpcSpritesheetAnimation(key)
    return animation.usedFramesPerRow / lpcSpritesheetFrameRate(animation.usedFramesPerRow)
}

/** Fraction of an LPC attack elapsed when its impact frame starts (attacks play at `frames × attack speed`). */
export function lpcSpritesheetImpactFraction(key: "attacking1" | "attacking2"): number {
    const animation = lpcSpritesheetAnimation(key)
    return (LPC_SPRITESHEET_IMPACT_FRAMES[key] - 1) / animation.usedFramesPerRow
}

/**
 * One row of an LPC sheet a creature plays for both of its attacks instead of the default LPC
 * attacks: start frame (up row), frame count and 1-based impact frame. The class (legacy visual),
 * the preview and the atlas exporter read the same row.
 */
export interface LpcAttackRow {
    startingFrame: number
    usedFramesPerRow: number
    impactFrame: number
}

/** Vania fires her crossbow on the thrust row and the bolt leaves on its sixth frame. */
export const VANIA_ATTACK_ROW: LpcAttackRow = { startingFrame: 52, usedFramesPerRow: 8, impactFrame: 6 }

/** Fraction of an attack row elapsed when its impact frame starts (attacks play at `frames × attack speed`). */
export function lpcAttackRowImpactFraction(row: LpcAttackRow): number {
    return (row.impactFrame - 1) / row.usedFramesPerRow
}
