/**
 * Timing the rig clips must keep: the legacy visual they replace. One reference per legacy layout
 * (standard SVG creatures and LPC spritesheets), read from the same layout modules the game uses.
 */
import {
    LPC_SPRITESHEET_FRAME_SIZE,
    LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW,
    lpcPlayedCycleSeconds,
    lpcPlayedFrames,
    lpcPlayedImpactFraction,
    lpcPlayedRow,
    lpcSpritesheetCycleSeconds,
    lpcSpritesheetImpactFraction,
    type LpcAnimationSet,
} from "../../src/game/creature/visual/LpcSpritesheetLayout.ts"
import {
    SVG_SPRITESHEET_ANIMATIONS,
    SVG_SPRITESHEET_FRAME_SIZE,
    SVG_SPRITESHEET_TOTAL_FRAMES_PER_ROW,
    svgSpritesheetCycleSeconds,
    svgSpritesheetImpactFraction,
} from "../../src/game/creature/visual/SvgSpritesheetLayout.ts"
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
 * LPC classes that attack from the spellcast row and channel from the shooting row (Banguela): both
 * atlas attacks land at the moment their single spellcast attack lands, and the channel keeps the
 * shooting row loop. Read from the same rows the class extracts (`LpcSpritesheetLayout`).
 */
export const LPC_SPELLCASTER_TIMING_REFERENCE: ClipTimingReference = {
    cycles: {
        idle: lpcSpritesheetCycleSeconds("idle"),
        walking: lpcSpritesheetCycleSeconds("walking"),
        casting: lpcPlayedCycleSeconds(lpcPlayedRow("casting", "lpc-spellcaster")!),
    },
    impactFractions: {
        attacking1: lpcPlayedImpactFraction(lpcPlayedRow("attacking1", "lpc-spellcaster")!),
        attacking2: lpcPlayedImpactFraction(lpcPlayedRow("attacking2", "lpc-spellcaster")!),
    },
}

export const TIMING_REFERENCES: Readonly<Record<LegacyLayout, ClipTimingReference>> = {
    svg: SVG_TIMING_REFERENCE,
    lpc: LPC_TIMING_REFERENCE,
}

/** Timing reference of the visual a rig atlas replaces: its layout, or the rows its class plays. */
export function timingReference(layout: LegacyLayout, animationSet?: LpcAnimationSet): ClipTimingReference {
    if (layout === "lpc" && animationSet === "lpc-spellcaster") return LPC_SPELLCASTER_TIMING_REFERENCE
    return TIMING_REFERENCES[layout]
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
export function legacyPage(layout: LegacyLayout, measured?: { width: number; height: number }, animationSet?: LpcAnimationSet): LegacyPage {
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
        playedFrames: lpcPlayedFrames(animationSet),
    }
}
