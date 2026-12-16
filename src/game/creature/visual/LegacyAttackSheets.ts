/**
 * Legacy attack spritesheets larger than the 64x64 creature frame (GRI-57). Some legacy characters
 * play their attack from a sheet of their own, with bigger frames, a different origin and an Arcade
 * body offset that keeps the hitbox in place while the bigger frame shows. Dependency-free so the
 * game (class and legacy visual), the asset preview and the offline atlas exporter (scripts/, Node)
 * read the same frames, cadence and impact frame.
 */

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

export const LEGACY_ATTACK_SHEETS: readonly LegacyAttackSheet[] = [ARTHAS_ATTACK_SHEET, LALATINA_ATTACK_SHEET]

export function legacyAttackSheet(creature: string): LegacyAttackSheet | undefined {
    return LEGACY_ATTACK_SHEETS.find((sheet) => sheet.creature === creature)
}

/** Fraction of the attack elapsed when its impact frame starts (attacks play at `frames × attack speed`). */
export function legacyAttackImpactFraction(sheet: LegacyAttackSheet): number {
    return (sheet.impactFrame - 1) / sheet.usedFramesPerRow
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

/** Frame range (inclusive) of one direction row of a legacy attack sheet: 0 up, 1 left, 2 down, 3 right. */
export function legacyAttackFrames(sheet: Pick<LegacyAttackSheet, "startingFrame" | "totalFramesPerRow" | "usedFramesPerRow" | "impactFrame">, column: number) {
    const range = spritesheetDirectionFrames(sheet.startingFrame, sheet.usedFramesPerRow, sheet.totalFramesPerRow, column)
    return { ...range, frameCount: sheet.usedFramesPerRow, impactFrame: sheet.impactFrame }
}

/** Frames the sheet plays in the four directions. */
export function legacyAttackPlayedFrames(sheet: LegacyAttackSheet): number {
    return sheet.usedFramesPerRow * 4
}
