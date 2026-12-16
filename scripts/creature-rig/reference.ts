/**
 * Timing the rig clips must keep: the legacy visual they replace. One reference per legacy layout
 * (standard SVG creatures and LPC spritesheets), read from the same layout modules the game uses.
 */
import {
    LPC_SPRITESHEET_ANIMATIONS,
    LPC_SPRITESHEET_FRAME_SIZE,
    LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW,
    lpcSpritesheetCycleSeconds,
    lpcSpritesheetImpactFraction,
} from "../../src/game/creature/visual/LpcSpritesheetLayout.ts"
import {
    SVG_SPRITESHEET_ANIMATIONS,
    SVG_SPRITESHEET_FRAME_SIZE,
    SVG_SPRITESHEET_TOTAL_FRAMES_PER_ROW,
    svgSpritesheetCycleSeconds,
    svgSpritesheetImpactFraction,
} from "../../src/game/creature/visual/SvgSpritesheetLayout.ts"
import {
    LPC_SPELLCASTER_ATTACK,
    LPC_SPELLCASTER_CASTING,
    legacyRowCycleSeconds,
    legacyRowImpactFraction,
    type LegacyAnimationRows,
} from "../../src/game/creature/visual/LpcSpellcasterLayout.ts"
import type { ClipTimingReference } from "./clips.ts"

/** Layout of the visual a rig atlas replaces. */
export type LegacyLayout = "svg" | "lpc"

export const SVG_TIMING_REFERENCE: ClipTimingReference = {
    cycles: {
        idle: svgSpritesheetCycleSeconds("idle"),
        walking: svgSpritesheetCycleSeconds("walking"),
        casting: svgSpritesheetCycleSeconds("casting"),
    },
    impactFractions: {
        attacking1: svgSpritesheetImpactFraction("attacking1"),
        attacking2: svgSpritesheetImpactFraction("attacking2"),
    },
}

/**
 * LPC sheets have no casting row (those creatures never play one), so the new casting loop keeps
 * the standard SVG cycle; every other action keeps the LPC timing.
 */
export const LPC_TIMING_REFERENCE: ClipTimingReference = {
    cycles: {
        idle: lpcSpritesheetCycleSeconds("idle"),
        walking: lpcSpritesheetCycleSeconds("walking"),
        casting: svgSpritesheetCycleSeconds("casting"),
    },
    impactFractions: {
        attacking1: lpcSpritesheetImpactFraction("attacking1"),
        attacking2: lpcSpritesheetImpactFraction("attacking2"),
    },
}

/**
 * LPC spellcasters (Megumin): the class plays one spellcast attack and a casting loop from the shoot
 * row. Both atlas attacks land at the moment that attack lands, and casting keeps the shoot loop;
 * idle and walking keep the LPC rows.
 */
export const LPC_SPELLCASTER_TIMING_REFERENCE: ClipTimingReference = {
    cycles: {
        idle: lpcSpritesheetCycleSeconds("idle"),
        walking: lpcSpritesheetCycleSeconds("walking"),
        casting: legacyRowCycleSeconds(LPC_SPELLCASTER_CASTING),
    },
    impactFractions: {
        attacking1: legacyRowImpactFraction(LPC_SPELLCASTER_ATTACK),
        attacking2: legacyRowImpactFraction(LPC_SPELLCASTER_ATTACK),
    },
}

export const TIMING_REFERENCES: Readonly<Record<LegacyLayout, ClipTimingReference>> = {
    svg: SVG_TIMING_REFERENCE,
    lpc: LPC_TIMING_REFERENCE,
}

export interface LegacyPage {
    width: number
    height: number
    /** Frames the legacy visual plays (every used frame of every action, 4 directions). */
    playedFrames: number
}

/**
 * Texture page the legacy visual loads. An SVG is rasterized at its 576x1280 size; an LPC PNG is
 * loaded whole (its real size, empty rows included), so the caller passes its measured size.
 */
export function legacyPage(layout: LegacyLayout, measured?: { width: number; height: number }, rows?: LegacyAnimationRows): LegacyPage {
    if (layout === "svg") {
        return {
            width: SVG_SPRITESHEET_TOTAL_FRAMES_PER_ROW * SVG_SPRITESHEET_FRAME_SIZE,
            height: SVG_SPRITESHEET_ANIMATIONS.length * 4 * SVG_SPRITESHEET_FRAME_SIZE,
            playedFrames: SVG_SPRITESHEET_ANIMATIONS.reduce((sum, animation) => sum + animation.usedFramesPerRow, 0) * 4,
        }
    }
    if (!measured) throw new Error("An LPC legacy page needs the measured PNG size")
    if (measured.width !== LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW * LPC_SPRITESHEET_FRAME_SIZE) {
        throw new Error(`LPC sheet must be ${LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW} frames wide, got ${measured.width}px`)
    }
    return {
        width: measured.width,
        height: measured.height,
        playedFrames: lpcPlayedFramesPerDirection(rows) * 4,
    }
}

/**
 * Frames one direction of an LPC creature plays: the standard rows, or the rows its class plays
 * instead (`rows`, shared rows counted once, e.g. one spellcast attack for both atlas attacks).
 */
function lpcPlayedFramesPerDirection(rows: LegacyAnimationRows | undefined): number {
    const played = new Map<number, number>()
    const animations = LPC_SPRITESHEET_ANIMATIONS.map((animation) => rows?.[animation.key] ?? animation)
    if (rows?.casting) animations.push(rows.casting)
    for (const { startingFrame, usedFramesPerRow } of animations) {
        played.set(startingFrame, Math.max(played.get(startingFrame) ?? 0, usedFramesPerRow))
    }
    return [...played.values()].reduce((sum, frames) => sum + frames, 0)
}
