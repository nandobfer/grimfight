/**
 * Legacy attack spritesheets larger than the 64x64 creature frame (GRI-57). Some legacy characters
 * play their attack from a sheet of their own, with bigger frames, a different origin and an Arcade
 * body offset that keeps the hitbox in place while the bigger frame shows. Dependency-free so the
 * game (class and legacy visual), the asset preview and the offline atlas exporter (scripts/, Node)
 * read the same frames, cadence and impact frame.
 */

/** Rig attack actions a legacy attack sheet can stand for. */
export const LEGACY_ATTACK_ACTIONS = ["attacking1", "attacking2"] as const
export type LegacyAttackAction = (typeof LEGACY_ATTACK_ACTIONS)[number]

/** One row of a legacy attack sheet: its frames and the frame (1-based) on which the attack lands. */
export interface LegacyAttackRow {
    /** First frame of the up row (rows go up > left > down > right). */
    startingFrame: number
    usedFramesPerRow: number
    impactFrame: number
}

/** The row each attack plays when a class attacks with two rows of the same sheet (Freud). */
export type LegacyAttackRows = Readonly<Record<LegacyAttackAction, LegacyAttackRow>>

export function isLegacyAttackAction(action: string): action is LegacyAttackAction {
    return (LEGACY_ATTACK_ACTIONS as readonly string[]).includes(action)
}

export interface LegacyAttackSheet {
    /** Creature that plays the sheet. */
    creature: string
    /** Phaser texture key of the sheet. */
    textureKey: string
    /** Path relative to public/assets. */
    path: string
    /** Square frame size of the sheet, in pixels. */
    frameSize: number
    /** Animation action the class plays (`<creature>-<action>-<direction>`). */
    action: string
    /** First frame of the up row (rows go up > left > down > right). */
    startingFrame: number
    usedFramesPerRow: number
    totalFramesPerRow: number
    /** Frame (1-based) on which the attack lands. */
    impactFrame: number
    /** Sprite origin while the sheet plays (the creature origin is 0.5, 0.75 on a 64x64 frame). */
    origin: { x: number; y: number }
    /** Arcade body offset while the sheet plays, so the 64x64 body stays under the creature. */
    bodyOffset: { x: number; y: number }
    /**
     * Two attacks from two rows of the sheet (GRI-68): the legacy class plays `attacking1` and
     * `attacking2`, each from its own row, with its own frame count and impact. Without it the class
     * plays the single row above as `action`.
     */
    rows?: LegacyAttackRows
}

/** The portion of a legacy attack sheet serialized for an atlas comparison. */
export type LegacyAttackPreview = Omit<LegacyAttackSheet, "creature" | "textureKey" | "bodyOffset">

export const ARTHAS_ATTACK_SHEET: LegacyAttackSheet = {
    creature: "arthas",
    textureKey: "arthas_attacking",
    path: "spritesheets/characters/arthas_attacking.png",
    frameSize: 192,
    action: "attacking",
    startingFrame: 1,
    usedFramesPerRow: 5,
    totalFramesPerRow: 6,
    impactFrame: 4,
    origin: { x: 0.5, y: 0.6 },
    bodyOffset: { x: 64, y: 64 },
}

export const LALATINA_ATTACK_SHEET: LegacyAttackSheet = {
    creature: "lalatina",
    textureKey: "lalatina_attacking",
    path: "spritesheets/characters/lalatina_attacking.png",
    frameSize: 192,
    action: "attacking",
    startingFrame: 1,
    usedFramesPerRow: 5,
    totalFramesPerRow: 6,
    impactFrame: 4,
    origin: { x: 0.5, y: 0.6 },
    bodyOffset: { x: 64, y: 64 },
}

/**
 * Freud (GRI-68): his class attacks with two rows of the 128x128 `freud_attacking.png` sheet, the
 * hooked psychic slash as `attacking2` and the long sweeping cut as `attacking1`. The single row
 * above `rows` is the sheet's first row (the `attacking2` one), read only where no action is named.
 */
export const FREUD_ATTACK_SHEET: LegacyAttackSheet = {
    creature: "freud",
    textureKey: "freud_attacking",
    path: "spritesheets/characters/freud_attacking.png",
    frameSize: 128,
    action: "attacking2",
    startingFrame: 1,
    usedFramesPerRow: 5,
    totalFramesPerRow: 13,
    impactFrame: 3,
    origin: { x: 0.5, y: 0.6 },
    bodyOffset: { x: 64, y: 64 },
    rows: {
        attacking1: { startingFrame: 52, usedFramesPerRow: 6, impactFrame: 3 },
        attacking2: { startingFrame: 1, usedFramesPerRow: 5, impactFrame: 3 },
    },
}

/**
 * Statikk (GRI-55): his class attacks with two rows of the 128x128 `statikk_attacking.png` sheet, the
 * short hooked crescent as `attacking2` and the long sweeping cut as `attacking1`. The single row
 * above `rows` is the sheet's first row (the `attacking2` one), read only where no action is named.
 */
export const STATIKK_ATTACK_SHEET: LegacyAttackSheet = {
    creature: "statikk",
    textureKey: "statikk_attacking",
    path: "spritesheets/characters/statikk_attacking.png",
    frameSize: 128,
    action: "attacking2",
    startingFrame: 1,
    usedFramesPerRow: 5,
    totalFramesPerRow: 13,
    impactFrame: 3,
    origin: { x: 0.5, y: 0.6 },
    bodyOffset: { x: 64, y: 64 },
    rows: {
        attacking1: { startingFrame: 52, usedFramesPerRow: 6, impactFrame: 3 },
        attacking2: { startingFrame: 1, usedFramesPerRow: 5, impactFrame: 3 },
    },
}

export const LEGACY_ATTACK_SHEETS: readonly LegacyAttackSheet[] = [ARTHAS_ATTACK_SHEET, LALATINA_ATTACK_SHEET, FREUD_ATTACK_SHEET, STATIKK_ATTACK_SHEET]

export function legacyAttackSheet(creature: string): LegacyAttackSheet | undefined {
    return LEGACY_ATTACK_SHEETS.find((sheet) => sheet.creature === creature)
}

type LegacyAttackRowSource = Pick<LegacyAttackSheet, "startingFrame" | "usedFramesPerRow" | "impactFrame" | "rows">

/**
 * Row of the sheet an attack plays: its own row when the sheet declares `rows`, otherwise the single
 * row of the sheet (both attacks, or a call that names no action).
 */
export function legacyAttackRow(sheet: LegacyAttackRowSource, action?: LegacyAttackAction): LegacyAttackRow {
    if (action && sheet.rows) return sheet.rows[action]
    return { startingFrame: sheet.startingFrame, usedFramesPerRow: sheet.usedFramesPerRow, impactFrame: sheet.impactFrame }
}

/**
 * Rows the legacy class plays: one per attack when the sheet declares `rows` (a row both attacks
 * share counts once), otherwise the single row.
 */
export function legacyAttackPlayedRows(sheet: LegacyAttackRowSource): LegacyAttackRow[] {
    if (!sheet.rows) return [legacyAttackRow(sheet)]
    return [...new Map(LEGACY_ATTACK_ACTIONS.map((action) => [sheet.rows![action].startingFrame, sheet.rows![action]])).values()]
}

/**
 * Fraction of the attack elapsed when its impact frame starts (attacks play at `frames × attack
 * speed`). With `rows`, each attack keeps the fraction of its own row.
 */
export function legacyAttackImpactFraction(sheet: LegacyAttackRowSource, action?: LegacyAttackAction): number {
    const row = legacyAttackRow(sheet, action)
    return (row.impactFrame - 1) / row.usedFramesPerRow
}

/**
 * Frame range (inclusive) one direction row of a fixed-grid spritesheet plays: rows go up > left >
 * down > right (`column` 0 to 3). The game (`CreatureAnimator.extractFromSpritesheet`) and the
 * asset preview build their animations from this same range.
 */
export function spritesheetDirectionFrames(startingFrame: number, usedFramesPerRow: number, totalFramesPerRow: number, column: number): { start: number; end: number } {
    const start = startingFrame + column * totalFramesPerRow
    return { start, end: start + usedFramesPerRow - 1 }
}

/**
 * Frame range (inclusive) of one direction row of a legacy attack sheet: 0 up, 1 left, 2 down,
 * 3 right. `action` picks the attack's own row when the sheet declares `rows`.
 */
export function legacyAttackFrames(sheet: LegacyAttackRowSource & Pick<LegacyAttackSheet, "totalFramesPerRow">, column: number, action?: LegacyAttackAction) {
    const row = legacyAttackRow(sheet, action)
    const range = spritesheetDirectionFrames(row.startingFrame, row.usedFramesPerRow, sheet.totalFramesPerRow, column)
    return { ...range, frameCount: row.usedFramesPerRow, impactFrame: row.impactFrame }
}

/** Frames the sheet plays in the four directions (every played row). */
export function legacyAttackPlayedFrames(sheet: LegacyAttackRowSource): number {
    return legacyAttackPlayedRows(sheet).reduce((sum, row) => sum + row.usedFramesPerRow, 0) * 4
}
