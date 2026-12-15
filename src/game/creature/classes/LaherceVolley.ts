/** Number of arrows fired by Laherce's Volley of arrows. */
export const LAHERCE_VOLLEY_ARROWS = 10
/** Total width of the volley cone, in radians. */
export const LAHERCE_VOLLEY_SPREAD = Math.PI / 3
/** Share of attack damage dealt by each arrow of the volley. */
export const LAHERCE_VOLLEY_DAMAGE_RATIO = 0.5

/** Launch angles of every arrow, evenly spread and centred on the aim direction. */
export function laherceVolleyAngles(baseAngle: number, count = LAHERCE_VOLLEY_ARROWS, spread = LAHERCE_VOLLEY_SPREAD): number[] {
    if (count <= 0) return []
    if (count === 1) return [baseAngle]

    const step = spread / (count - 1)
    return Array.from({ length: count }, (_, index) => baseAngle - spread / 2 + step * index)
}
