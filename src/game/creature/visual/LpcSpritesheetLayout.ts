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

/** Action a creature plays from its spritesheet rows (the five rig atlas actions). */
export type LpcRowAction = LpcSpritesheetAnimationKey | "casting"

/**
 * One row (per direction) an LPC creature plays: where it starts on the sheet, how many frames it
 * uses and, for attacks, the frame the attack lands on. Classes that pick other rows than the
 * default layout (the spellcasters) declare them as a list of rows, so the class, the rig exporter
 * timing reference, the size inventory and the preview read the same rows.
 */
export interface LpcAnimationRow {
    key: LpcRowAction
    startingFrame: number
    usedFramesPerRow: number
    /** 1-based impact frame (attacks only). */
    impactFrame?: number
}

/** The default LPC rows as `LpcAnimationRow`s: no casting row, attacks on the default impact frame. */
export const LPC_DEFAULT_ROWS: readonly LpcAnimationRow[] = LPC_SPRITESHEET_ANIMATIONS.map((animation) => ({
    key: animation.key,
    startingFrame: animation.startingFrame,
    usedFramesPerRow: animation.usedFramesPerRow,
    ...(animation.key === "attacking1" || animation.key === "attacking2" ? { impactFrame: LPC_SPRITESHEET_IMPACT_FRAMES[animation.key] } : {}),
}))

/** Spellcast row of an LPC sheet as the spellcasters play it: skips its first frame and lands on the last one used. */
const LPC_SPELLCAST_ATTACK = { startingFrame: 1, usedFramesPerRow: 6, impactFrame: 6 } as const
/** Shoot row of an LPC sheet (arm stretched forward), played whole as the channel loop. */
const LPC_SHOOT_CHANNEL = { startingFrame: 208, usedFramesPerRow: 13 } as const

/**
 * Rows of an LPC spellcaster (Jadis): both attacks play the spellcast row and the channel plays the
 * shoot row; idle and walking keep the default rows.
 */
export const LPC_SPELLCASTER_ROWS: readonly LpcAnimationRow[] = [
    ...LPC_DEFAULT_ROWS.filter((row) => row.key === "idle" || row.key === "walking"),
    { key: "attacking1", ...LPC_SPELLCAST_ATTACK },
    { key: "attacking2", ...LPC_SPELLCAST_ATTACK },
    { key: "casting", ...LPC_SHOOT_CHANNEL },
]

export function lpcAnimationRow(rows: readonly LpcAnimationRow[], key: LpcRowAction): LpcAnimationRow | undefined {
    return rows.find((row) => row.key === key)
}

/** Seconds one loop of a row lasts at the rate the game gives it. */
export function lpcRowCycleSeconds(row: LpcAnimationRow): number {
    return row.usedFramesPerRow / lpcSpritesheetFrameRate(row.usedFramesPerRow)
}

/** Fraction of an attack row elapsed when its impact frame starts. */
export function lpcRowImpactFraction(row: LpcAnimationRow): number {
    if (row.impactFrame === undefined) throw new Error(`LPC row "${row.key}" has no impact frame`)
    return (row.impactFrame - 1) / row.usedFramesPerRow
}

/** Distinct sheet frames a set of rows plays in the four directions (rows shared by two actions count once). */
export function lpcRowsPlayedFrames(rows: readonly LpcAnimationRow[]): number {
    const frames = new Set<number>()
    for (const row of rows) {
        for (let direction = 0; direction < 4; direction++) {
            const start = row.startingFrame + direction * LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW
            for (let index = 0; index < row.usedFramesPerRow; index++) frames.add(start + index)
        }
    }
    return frames.size
}
