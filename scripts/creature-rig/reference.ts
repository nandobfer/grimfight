/**
 * Timing the rig clips must keep: the legacy visual they replace. One reference per legacy layout
 * (standard SVG creatures and LPC spritesheets), read from the same layout modules the game uses.
 */
import {
    LPC_DEFAULT_ROWS,
    LPC_SPRITESHEET_FRAME_SIZE,
    LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW,
    lpcAnimationRow,
    lpcRowCycleSeconds,
    lpcRowImpactFraction,
    lpcRowsPlayedFrames,
    type LpcAnimationRow,
    type LpcRowAction,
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

function requiredRow(rows: readonly LpcAnimationRow[], key: LpcRowAction): LpcAnimationRow {
    const row = lpcAnimationRow(rows, key)
    if (!row) throw new Error(`LPC rows have no "${key}" row`)
    return row
}

/**
 * Timing of an LPC creature from the rows it plays (the default rows, or a class's own rows such as
 * the spellcasters'). Without a casting row (the default LPC creatures never play one) the new casting
 * loop keeps the standard SVG cycle.
 */
export function lpcTimingReference(rows: readonly LpcAnimationRow[]): ClipTimingReference {
    const casting = lpcAnimationRow(rows, "casting")
    return {
        cycles: {
            idle: lpcRowCycleSeconds(requiredRow(rows, "idle")),
            walking: lpcRowCycleSeconds(requiredRow(rows, "walking")),
            casting: casting ? lpcRowCycleSeconds(casting) : svgSpritesheetCycleSeconds("casting"),
        },
        impactFractions: {
            attacking1: lpcRowImpactFraction(requiredRow(rows, "attacking1")),
            attacking2: lpcRowImpactFraction(requiredRow(rows, "attacking2")),
        },
    }
}

/** The default LPC rows: every action keeps the LPC timing, casting keeps the standard SVG cycle. */
export const LPC_TIMING_REFERENCE: ClipTimingReference = lpcTimingReference(LPC_DEFAULT_ROWS)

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
 * loaded whole (its real size, empty rows included), so the caller passes its measured size, and
 * the rows its class plays (the default LPC rows unless given).
 */
export function legacyPage(layout: LegacyLayout, measured?: { width: number; height: number }, rows: readonly LpcAnimationRow[] = LPC_DEFAULT_ROWS): LegacyPage {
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
        playedFrames: lpcRowsPlayedFrames(rows),
    }
}
