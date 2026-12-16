/**
 * Timing the rig clips must keep: the legacy visual they replace. One reference per legacy layout
 * (standard SVG creatures and LPC spritesheets), read from the same layout modules the game uses.
 */
import {
    LPC_SPRITESHEET_ANIMATIONS,
    LPC_SPRITESHEET_FRAME_SIZE,
    LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW,
    lpcAttackRowImpactFraction,
    lpcSpritesheetAnimation,
    lpcSpritesheetCycleSeconds,
    lpcSpritesheetImpactFraction,
    type LpcAttackRows,
} from "../../src/game/creature/visual/LpcSpritesheetLayout.ts"
import {
    SVG_SPRITESHEET_ANIMATIONS,
    SVG_SPRITESHEET_FRAME_SIZE,
    SVG_SPRITESHEET_TOTAL_FRAMES_PER_ROW,
    svgSpritesheetCycleSeconds,
    svgSpritesheetImpactFraction,
} from "../../src/game/creature/visual/SvgSpritesheetLayout.ts"
import { legacyAttackImpactFraction, type LegacyAttackSheet } from "../../src/game/creature/visual/LegacyAttackSheets.ts"
import { LPC_SPELLCASTER_ATTACK_ROWS, LPC_SPELLCASTER_CASTING, lpcRowCycleSeconds } from "../../src/game/creature/visual/LpcSpellcasterLayout.ts"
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
 * Timing of an LPC sheet. LPC sheets have no casting row (those creatures never play one), so the
 * new casting loop keeps the standard SVG cycle; every other action keeps the LPC timing. A class
 * that attacks with other rows (`attacks`, e.g. the shooting row) keeps the impact of those rows.
 */
export function lpcTimingReference(attacks?: LpcAttackRows): ClipTimingReference {
    return {
        cycles: {
            idle: lpcSpritesheetCycleSeconds("idle"),
            walking: lpcSpritesheetCycleSeconds("walking"),
            casting: svgSpritesheetCycleSeconds("casting"),
        },
        impactFractions: {
            attacking1: attacks ? lpcAttackRowImpactFraction(attacks.attacking1) : lpcSpritesheetImpactFraction("attacking1"),
            attacking2: attacks ? lpcAttackRowImpactFraction(attacks.attacking2) : lpcSpritesheetImpactFraction("attacking2"),
        },
    }
}

export const LPC_TIMING_REFERENCE: ClipTimingReference = lpcTimingReference()

export const TIMING_REFERENCES: Readonly<Record<LegacyLayout, ClipTimingReference>> = {
    svg: SVG_TIMING_REFERENCE,
    lpc: LPC_TIMING_REFERENCE,
}

/**
 * Timing of a legacy class that plays a larger attack sheet of its own (`LegacyAttackSheets`)
 * instead of the layout's attack rows: both rig attacks land at that sheet's impact moment, and
 * the loops keep the layout's timing.
 */
export function legacyAttackTimingReference(base: ClipTimingReference, sheet: LegacyAttackSheet): ClipTimingReference {
    const fraction = legacyAttackImpactFraction(sheet)
    return { cycles: { ...base.cycles }, impactFractions: { attacking1: fraction, attacking2: fraction } }
}

export interface LegacyPage {
    width: number
    height: number
    /** Frames the legacy visual plays (every used frame of every action, 4 directions). */
    playedFrames: number
}

const isAttack = (key: string) => key === "attacking1" || key === "attacking2"

/**
 * Texture page the legacy visual loads. An SVG is rasterized at its 576x1280 size; an LPC PNG is
 * loaded whole (its real size, empty rows included), so the caller passes its measured size, and the
 * attack rows its class plays when they are not the default ones (a row played by both attacks counts once).
 * With a legacy attack sheet of its own (`attackSheet`) the class plays that sheet instead of the
 * page's attack rows, so the page's played frames leave its attacks out (the sheet is a texture of
 * its own, measured apart).
 */
export function legacyPage(layout: LegacyLayout, measured?: { width: number; height: number }, attacks?: LpcAttackRows, attackSheet?: LegacyAttackSheet): LegacyPage {
    const played = (animations: readonly { key: string; usedFramesPerRow: number }[]) =>
        animations.filter((animation) => !attackSheet || !isAttack(animation.key)).reduce((sum, animation) => sum + animation.usedFramesPerRow, 0) * 4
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
    const loops = lpcSpritesheetAnimation("idle").usedFramesPerRow + lpcSpritesheetAnimation("walking").usedFramesPerRow
    const attackRows = attacks
        ? [...new Map(Object.values(attacks).map((row) => [row.startingFrame, row.usedFramesPerRow])).values()]
        : [lpcSpritesheetAnimation("attacking1").usedFramesPerRow, lpcSpritesheetAnimation("attacking2").usedFramesPerRow]
    return {
        width: measured.width,
        height: measured.height,
        playedFrames: attackSheet ? played(LPC_SPRITESHEET_ANIMATIONS) : (loops + attackRows.reduce((sum, frames) => sum + frames, 0)) * 4,
    }
}

/**
 * Megumin (GRI-50): both atlas attacks land where her single LPC spellcast attack lands, and the
 * casting loop keeps the cycle of the shoot row of her sheet (her class never plays it, but the
 * atlas loop mirrors the length it always had).
 */
export const LPC_SPELLCASTER_TIMING_REFERENCE: ClipTimingReference = {
    ...lpcTimingReference(LPC_SPELLCASTER_ATTACK_ROWS),
    cycles: { ...lpcTimingReference().cycles, casting: lpcRowCycleSeconds(LPC_SPELLCASTER_CASTING) },
}
