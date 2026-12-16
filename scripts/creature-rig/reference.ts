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
import { legacyClassAttackImpactFraction, type LegacyClassAttack } from "../../src/game/creature/visual/LegacyClassAttacks.ts"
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

const isAttack = (key: string) => key === "attacking1" || key === "attacking2"

export const TIMING_REFERENCES: Readonly<Record<LegacyLayout, ClipTimingReference>> = {
    svg: SVG_TIMING_REFERENCE,
    lpc: LPC_TIMING_REFERENCE,
}

/**
 * Timing of a class that plays a single attack of its own on its legacy sheet (`LegacyClassAttacks`)
 * instead of the layout's attack rows: both rig attacks land at that attack's impact moment, and the
 * loops keep the layout's timing.
 */
export function legacyClassAttackTimingReference(base: ClipTimingReference, attack: LegacyClassAttack): ClipTimingReference {
    const fraction = legacyClassAttackImpactFraction(attack)
    return { cycles: { ...base.cycles }, impactFractions: { attacking1: fraction, attacking2: fraction } }
}

export interface LegacyPage {
    width: number
    height: number
    /** Frames the legacy visual plays (every used frame of every action, 4 directions). */
    playedFrames: number
}

/**
 * Texture page the legacy visual loads. An SVG is rasterized at its 576x1280 size; an LPC PNG is
 * loaded whole (its real size, empty rows included), so the caller passes its measured size. A class
 * with a legacy attack of its own plays that attack instead of the layout's attack rows, so the
 * played frames count it in their place.
 */
export function legacyPage(layout: LegacyLayout, measured?: { width: number; height: number }, classAttack?: LegacyClassAttack): LegacyPage {
    const played = (animations: readonly { key: string; usedFramesPerRow: number }[]) => {
        const loops = animations.filter((animation) => !classAttack || !isAttack(animation.key))
        return (loops.reduce((sum, animation) => sum + animation.usedFramesPerRow, 0) + (classAttack?.usedFramesPerRow ?? 0)) * 4
    }
    if (layout === "svg") {
        return {
            width: SVG_SPRITESHEET_TOTAL_FRAMES_PER_ROW * SVG_SPRITESHEET_FRAME_SIZE,
            height: SVG_SPRITESHEET_ANIMATIONS.length * 4 * SVG_SPRITESHEET_FRAME_SIZE,
            playedFrames: played(SVG_SPRITESHEET_ANIMATIONS),
        }
    }
    if (!measured) throw new Error("An LPC legacy page needs the measured PNG size")
    if (measured.width !== LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW * LPC_SPRITESHEET_FRAME_SIZE) {
        throw new Error(`LPC sheet must be ${LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW} frames wide, got ${measured.width}px`)
    }
    return {
        width: measured.width,
        height: measured.height,
        playedFrames: played(LPC_SPRITESHEET_ANIMATIONS),
    }
}
