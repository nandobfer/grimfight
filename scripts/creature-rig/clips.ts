/** Clip timing: hold expansion, impact frames, cycles and the checks the exporter enforces. Pure. */
import type { ClipDef, PoseLibrary, RigAction, RigDirection } from "./types.ts"

export const RIG_ACTIONS: readonly RigAction[] = ["idle", "walking", "attacking1", "attacking2", "casting"]
export const RIG_DIRECTIONS: readonly RigDirection[] = ["up", "left", "down", "right"]
export const ATTACK_ACTIONS = ["attacking1", "attacking2"] as const
export const LOOP_ACTIONS = ["idle", "walking", "casting"] as const

export type AttackAction = (typeof ATTACK_ACTIONS)[number]
export type LoopAction = (typeof LOOP_ACTIONS)[number]

export interface ExpandedClip {
    action: RigAction
    frameRate: number
    /** Distinct poses in play order. */
    poses: string[]
    /** Ticks each distinct pose is held (same length as `poses`). */
    holds: number[]
    /** Index into `poses` for every played frame (holds expanded). */
    sequence: number[]
    /** Phaser frame index (1-based) of the first frame of the impact pose. */
    impactFrame?: number
}

/** What the clips must keep from the visual they replace. */
export interface ClipTimingReference {
    /** Seconds one loop lasts. */
    cycles: Readonly<Record<LoopAction, number>>
    /** Fraction of the attack elapsed when the impact frame starts. */
    impactFractions: Readonly<Record<AttackAction, number>>
}

export function atlasFrameName(action: RigAction, direction: RigDirection, poseIndex: number): string {
    return `${action}_${direction}_${poseIndex}`
}

export function atlasAnimationName(action: RigAction, direction: RigDirection): string {
    return `${action}_${direction}`
}

export function expandClip(clip: ClipDef): ExpandedClip {
    const poses: string[] = []
    const holds: number[] = []
    const sequence: number[] = []
    let impactFrame: number | undefined

    clip.frames.forEach((frame, index) => {
        const hold = frame.hold ?? 1
        if (!isValidHold(hold)) throw new Error(`${clip.action}: hold of "${frame.pose}" must be a positive integer, got ${hold}`)
        if (frame.impact && impactFrame === undefined) impactFrame = sequence.length + 1
        poses.push(frame.pose)
        holds.push(hold)
        for (let tick = 0; tick < hold; tick++) sequence.push(index)
    })

    return { action: clip.action, frameRate: clip.frameRate, poses, holds, sequence, impactFrame }
}

/** Finite positive integer: anything else (0, fractions, Infinity, NaN) cannot be expanded into frames. */
export function isValidHold(hold: number): boolean {
    return Number.isInteger(hold) && hold >= 1
}

export function clipCycleSeconds(clip: ExpandedClip): number {
    return clip.sequence.length / clip.frameRate
}

export function clipImpactFraction(clip: ExpandedClip): number | undefined {
    return clip.impactFrame === undefined ? undefined : (clip.impactFrame - 1) / clip.sequence.length
}

const FRACTION_TOLERANCE = 1e-9

/** Every problem that keeps a clip set from replacing the reference visual (empty = valid). */
export function clipProblems(clips: readonly ClipDef[], poses: PoseLibrary, reference: ClipTimingReference): string[] {
    const problems: string[] = []

    for (const action of RIG_ACTIONS) {
        const count = clips.filter((clip) => clip.action === action).length
        if (count !== 1) problems.push(`${action}: expected one clip, found ${count}`)
    }

    for (const clip of clips) {
        if (!(clip.frameRate > 0)) problems.push(`${clip.action}: frame rate must be positive`)
        if (clip.frames.length === 0) problems.push(`${clip.action}: has no frames`)

        let validHolds = true
        for (const frame of clip.frames) {
            if (!poses[frame.pose]) problems.push(`${clip.action}: unknown pose "${frame.pose}"`)
            const hold = frame.hold ?? 1
            if (!isValidHold(hold)) {
                problems.push(`${clip.action}: hold of "${frame.pose}" must be a positive integer`)
                validHolds = false
            }
        }
        // Timing checks need the expanded clip; an invalid hold (e.g. Infinity) cannot be expanded.
        if (!validHolds) continue

        const impacts = clip.frames.filter((frame) => frame.impact).length
        const expanded = expandClip(clip)

        if ((ATTACK_ACTIONS as readonly string[]).includes(clip.action)) {
            if (impacts !== 1) {
                problems.push(`${clip.action}: expected exactly one impact pose, found ${impacts}`)
                continue
            }
            const fraction = clipImpactFraction(expanded)!
            const expected = reference.impactFractions[clip.action as AttackAction]
            if (Math.abs(fraction - expected) > FRACTION_TOLERANCE) {
                problems.push(`${clip.action}: impact lands at ${fraction.toFixed(3)} of the attack, the current visual lands at ${expected.toFixed(3)}`)
            }
            continue
        }

        if (impacts !== 0) problems.push(`${clip.action}: only attacks carry an impact pose`)

        const expectedCycle = reference.cycles[clip.action as LoopAction]
        const cycle = clipCycleSeconds(expanded)
        if (Math.abs(cycle - expectedCycle) > 1 / clip.frameRate + FRACTION_TOLERANCE) {
            problems.push(`${clip.action}: loop lasts ${cycle.toFixed(3)}s, the current visual lasts ${expectedCycle.toFixed(3)}s`)
        }
    }

    return problems
}
