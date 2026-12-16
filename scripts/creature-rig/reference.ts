/** Timing the rig clips must keep: the standard SVG creature animations they replace. */
import { svgSpritesheetCycleSeconds, svgSpritesheetImpactFraction } from "../../src/game/creature/visual/SvgSpritesheetLayout.ts"
import type { ClipTimingReference } from "./clips.ts"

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
