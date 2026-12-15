/**
 * Visual-only plan and geometry of Dranho's channel beam. Pure (no Phaser): the graphics
 * profile decides how much decorative detail is drawn, never the channel cadence, damage or
 * target rules (those live in DranhoChannel.ts and are not read here).
 */

import type { GraphicsProfile } from "../../systems/Graphics/GraphicsQuality"

/** The ally list used by the AP-flow decoration is refreshed at most this often. */
export const DRANHO_ALLY_FLOW_REFRESH_MS = 250

export interface DranhoChannelFxPlan {
    beamStrands: number
    beamLayers: number
    pathSteps: number
    orbitMotes: number
    allyFlowSources: number
    allyFlowParticles: number
    decorIntervalMs: number
}

export function planDranhoChannelFx(profile: GraphicsProfile): DranhoChannelFxPlan {
    const d = profile.dranho
    const whole = (value: number, min: number) => Math.max(min, Math.floor(Number.isFinite(value) ? value : min))
    return {
        // At least one strand and the core layer: the beam itself is a combat signal.
        beamStrands: whole(d.beamStrands, 1),
        beamLayers: Math.min(3, whole(d.beamLayers, 1)),
        pathSteps: whole(d.pathSteps, 2),
        orbitMotes: whole(d.orbitMotes, 0),
        allyFlowSources: whole(d.allyFlowSources, 0),
        allyFlowParticles: whole(d.allyFlowParticles, 0),
        decorIntervalMs: Math.max(0, Number.isFinite(d.decorIntervalMs) ? d.decorIntervalMs : 0),
    }
}

/** Whether the decorative layer is due for a redraw. */
export function isDranhoDecorDue(lastDrawAt: number | undefined, now: number, intervalMs: number): boolean {
    if (lastDrawAt === undefined) return true
    if (intervalMs <= 0) return true
    return now - lastDrawAt >= intervalMs || now < lastDrawAt
}

/**
 * Writes `steps + 1` points of a quadratic curve (x0, y0, x1, y1, ...) into a reused buffer.
 * The first point is the start and the last point is exactly the end (the target).
 */
export function writeQuadraticPath(
    buffer: number[],
    startX: number,
    startY: number,
    controlX: number,
    controlY: number,
    endX: number,
    endY: number,
    steps: number
): number[] {
    const count = Math.max(1, Math.floor(steps))
    buffer.length = (count + 1) * 2
    for (let i = 0; i <= count; i++) {
        const t = i / count
        const inverse = 1 - t
        buffer[i * 2] = inverse * inverse * startX + 2 * inverse * t * controlX + t * t * endX
        buffer[i * 2 + 1] = inverse * inverse * startY + 2 * inverse * t * controlY + t * t * endY
    }
    buffer[count * 2] = endX
    buffer[count * 2 + 1] = endY
    return buffer
}

export function quadraticPoint(startX: number, startY: number, controlX: number, controlY: number, endX: number, endY: number, t: number, out: { x: number; y: number }) {
    const inverse = 1 - t
    out.x = inverse * inverse * startX + 2 * inverse * t * controlX + t * t * endX
    out.y = inverse * inverse * startY + 2 * inverse * t * controlY + t * t * endY
    return out
}
