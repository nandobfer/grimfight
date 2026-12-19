import { EDNO_SHIELD_BULGE as bow, EDNO_SHIELD_WIDTH } from "../creature/classes/EdnoAegis"

type Point = { x: number; y: number }
const span = EDNO_SHIELD_WIDTH / 2

/** Project an already accepted Arcade contact onto the nearest luminous rim. */
export function spectralContact(centers: readonly Point[], angle: number, contact: Point, velocity?: Point) {
    const c = Math.cos(angle),
        s = Math.sin(angle)
    const transverse = (contact.y - centers[0].y) * c - (contact.x - centers[0].x) * s
    const y = Math.max(-span, Math.min(span, transverse))
    const x = bow * (0.5 - (y / span) ** 2)
    const incoming = velocity && velocity.x * c + velocity.y * s < 0
    let index = 0,
        best = Infinity
    for (let i = 0; i < centers.length; i++) {
        const axial = (contact.x - centers[i].x) * c + (contact.y - centers[i].y) * s
        const distance = Math.abs(axial - x)
        if (distance < best - 1e-8 || (incoming && Math.abs(distance - best) < 1e-8)) {
            best = distance
            index = i
        }
    }
    return {
        index,
        x: centers[index].x + c * x - s * y,
        y: centers[index].y + s * x + c * y,
        angle: angle + Math.atan((2 * bow * y) / (span * span)),
    }
}
