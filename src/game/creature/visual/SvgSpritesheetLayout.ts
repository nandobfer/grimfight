/**
 * Layout of the standard SVG creature spritesheet (docs/svg-spritesheets.md). Dependency-free so
 * the game adapter, the asset preview and the offline atlas exporter (scripts/, Node) share one
 * reference for frame counts, playback cadence and attack impact frames.
 */

export const SVG_SPRITESHEET_FRAME_SIZE = 64
export const SVG_SPRITESHEET_TOTAL_FRAMES_PER_ROW = 9

export const SVG_SPRITESHEET_ANIMATIONS = [
    { key: "idle", startingFrame: 0, usedFramesPerRow: 2 },
    { key: "walking", startingFrame: 36, usedFramesPerRow: 9 },
    { key: "attacking1", startingFrame: 72, usedFramesPerRow: 8 },
    { key: "attacking2", startingFrame: 108, usedFramesPerRow: 6 },
    { key: "casting", startingFrame: 144, usedFramesPerRow: 7 },
] as const

export type SvgSpritesheetAnimationKey = (typeof SVG_SPRITESHEET_ANIMATIONS)[number]["key"]

/** Phaser animation frame index (1-based, `animationupdate`) on which each attack lands. */
export const SVG_SPRITESHEET_IMPACT_FRAMES: Readonly<Record<"attacking1" | "attacking2", number>> = {
    attacking1: 5,
    attacking2: 4,
}

/** Default playback rate `Creature.extractAnimationsFromSpritesheet` gives a row of `usedFramesPerRow` frames. */
export function svgSpritesheetFrameRate(usedFramesPerRow: number): number {
    return usedFramesPerRow + 1
}

/** Seconds one loop of a standard SVG animation lasts at its default rate. */
export function svgSpritesheetCycleSeconds(key: SvgSpritesheetAnimationKey): number {
    const animation = SVG_SPRITESHEET_ANIMATIONS.find((entry) => entry.key === key)
    if (!animation) throw new Error(`Unknown SVG spritesheet animation "${key}"`)
    return animation.usedFramesPerRow / svgSpritesheetFrameRate(animation.usedFramesPerRow)
}

/**
 * Fraction of an attack animation elapsed when its impact frame starts. Attacks play with
 * `frameRate = frames * attackSpeed`, so this fraction is the impact moment whatever the frame count.
 */
export function impactFraction(impactFrame: number, frameCount: number): number {
    return (impactFrame - 1) / frameCount
}

export function svgSpritesheetImpactFraction(key: "attacking1" | "attacking2"): number {
    const animation = SVG_SPRITESHEET_ANIMATIONS.find((entry) => entry.key === key)!
    return impactFraction(SVG_SPRITESHEET_IMPACT_FRAMES[key], animation.usedFramesPerRow)
}
