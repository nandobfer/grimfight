/**
 * Visual launch offset of a projectile (pure, no Phaser). A shot may be drawn leaving a point other
 * than its physics body (Vania's crossbow, GRI-58): the drawing starts there and converges onto the
 * body's line within a short distance of flight, so for the rest of the flight (contacts, wall hits)
 * what is drawn is exactly where the projectile is. The body never moves for it.
 */

/** Flight distance (world pixels) over which a launch offset fades to nothing. */
export const PROJECTILE_VISUAL_CONVERGENCE_DISTANCE = 40

const CONVERGED = 1e-6

export interface VisualShift {
    x: number
    y: number
}

/** Offset still drawn after the body flew `traveled` pixels: linear from `launch` to zero. */
export function visualShiftAt(launch: VisualShift, traveled: number, distance = PROJECTILE_VISUAL_CONVERGENCE_DISTANCE): VisualShift {
    const remaining = distance > 0 ? Math.max(0, 1 - Math.max(0, traveled) / distance) : 0
    // The body position is rebuilt from the drawing every frame: float residue would never settle.
    if (remaining < CONVERGED) return { x: 0, y: 0 }
    return { x: launch.x * remaining, y: launch.y * remaining }
}
