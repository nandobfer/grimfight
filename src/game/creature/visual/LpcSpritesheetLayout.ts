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
 * Rows of the LPC classes that do not play the two standard attacks: one attack from the spellcast
 * row and a channel loop from the shooting row (Banguela; Sorcerer, Melo and Mage use the same rows).
 * The class extracts them itself (`extractAttackingAnimation`) when it plays its LPC sheet.
 */
export const LPC_SPELLCAST_ATTACK = { key: "attacking", startingFrame: 1, usedFramesPerRow: 6, impactFrame: 6 } as const
export const LPC_SHOOT_CAST = { key: "casting", startingFrame: 208, usedFramesPerRow: 13 } as const

/**
 * Which rows of an LPC sheet a creature really plays. `lpc-spellcaster`: every attack it makes is the
 * spellcast row (`LPC_SPELLCAST_ATTACK`) and its channel is the shooting row (`LPC_SHOOT_CAST`). A
 * rig atlas replacing such a sheet keeps that timing, and the preview shows those rows as "current".
 */
export type LpcAnimationSet = "lpc-spellcaster"

export interface LpcPlayedRow {
    startingFrame: number
    usedFramesPerRow: number
    /** Impact frame (1-based) of an attack row. */
    impactFrame?: number
}

/** Row an LPC creature plays for a standard action, or `undefined` when its sheet has none (casting on the default layout). */
export function lpcPlayedRow(action: string, set?: LpcAnimationSet): LpcPlayedRow | undefined {
    if (set === "lpc-spellcaster") {
        if (action === "attacking1" || action === "attacking2") return { ...LPC_SPELLCAST_ATTACK }
        if (action === "casting") return { ...LPC_SHOOT_CAST }
    }
    const animation = LPC_SPRITESHEET_ANIMATIONS.find((entry) => entry.key === action)
    if (!animation) return undefined
    const impactFrame = action === "attacking1" || action === "attacking2" ? LPC_SPRITESHEET_IMPACT_FRAMES[action] : undefined
    return { startingFrame: animation.startingFrame, usedFramesPerRow: animation.usedFramesPerRow, ...(impactFrame ? { impactFrame } : {}) }
}

/** Seconds one loop of a played LPC row lasts at its default rate. */
export function lpcPlayedCycleSeconds(row: LpcPlayedRow): number {
    return row.usedFramesPerRow / lpcSpritesheetFrameRate(row.usedFramesPerRow)
}

/** Fraction of a played LPC attack row elapsed when its impact frame starts. */
export function lpcPlayedImpactFraction(row: LpcPlayedRow): number {
    if (row.impactFrame === undefined) throw new Error("Not an attack row: it has no impact frame")
    return (row.impactFrame - 1) / row.usedFramesPerRow
}

/** Frames an LPC creature plays in the four directions (texture memory comparison of a migration). */
export function lpcPlayedFrames(set?: LpcAnimationSet): number {
    const actions = set === "lpc-spellcaster" ? ["idle", "walking", "attacking", "casting"] : LPC_SPRITESHEET_ANIMATIONS.map((animation) => animation.key)
    const rows = actions.map((action) => (action === "attacking" ? LPC_SPELLCAST_ATTACK : lpcPlayedRow(action, set)!))
    return rows.reduce((sum, row) => sum + row.usedFramesPerRow, 0) * 4
}
