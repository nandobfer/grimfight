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

/** One row of an LPC sheet that a creature plays as an attack, with the frame it lands on (1-based). */
export interface LpcAttackRow {
    startingFrame: number
    usedFramesPerRow: number
    impactFrame: number
}

/**
 * Attack rows of a creature whose class plays other LPC rows than the default thrust and slash.
 * The rig exporter keeps their impact moment, and the preview shows these rows for the legacy side.
 */
export type LpcAttackRows = Readonly<Record<"attacking1" | "attacking2", LpcAttackRow>>

/** An LPC row a class extracts as its `casting` loop (the spellcasters: the shoot row). No impact frame. */
export type LpcLoopRow = Pick<LpcAttackRow, "startingFrame" | "usedFramesPerRow">

/** The shooting row of the LPC layout (bow / throw, 13 frames), landing late in the motion. */
export const LPC_SPRITESHEET_SHOOT_ANIMATION: LpcAttackRow = { startingFrame: 208, usedFramesPerRow: 13, impactFrame: 9 }

/** Both attacks play the shooting row (ranged throwers such as the demonic). */
export const LPC_SHOOT_ATTACK_ROWS: LpcAttackRows = {
    attacking1: LPC_SPRITESHEET_SHOOT_ANIMATION,
    attacking2: LPC_SPRITESHEET_SHOOT_ANIMATION,
}

/** Fraction of an attack row elapsed when its impact frame starts. */
export function lpcAttackRowImpactFraction(row: LpcAttackRow): number {
    return (row.impactFrame - 1) / row.usedFramesPerRow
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

/** Vania fires her crossbow on the thrust row and the bolt leaves on its sixth frame. */
export const VANIA_ATTACK_ROW: LpcAttackRow = { startingFrame: 52, usedFramesPerRow: 8, impactFrame: 6 }

/** Both of Vania's attacks play the thrust row (`attacking1` and `attacking2` only differ in the atlas). */
export const VANIA_ATTACK_ROWS: LpcAttackRows = { attacking1: VANIA_ATTACK_ROW, attacking2: VANIA_ATTACK_ROW }
