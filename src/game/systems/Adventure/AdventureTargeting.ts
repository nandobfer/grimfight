import { clearLine, inside, type Obstacles } from "./AdventureGeometry"
import { training, type Point, type Rect, type AdventureCommand } from "./AdventureTypes"

type Candidate = Point & { id: string; active: boolean; health: number; canBeTargeted: boolean; visible: boolean }
export interface Aim {
    origin: Point
    command: AdventureCommand
    view: Rect
    range: number
    halfAngle: number
    walls: Obstacles
    alignment: number
    margin: number
    personalSight?: boolean
}

export function reachable(a: Point, b: Candidate, range: number, walls: Obstacles, personalSight = false) {
    return (
        b.active &&
        b.health > 0 &&
        b.canBeTargeted &&
        (personalSight || b.visible) &&
        Math.hypot(b.x - a.x, b.y - a.y) <= range &&
        clearLine(a, b, walls)
    )
}

export function score(b: Candidate, aim: Aim) {
    const {
        origin: a,
        command: { aimX, aimY },
        range,
        halfAngle,
        view,
        alignment,
        walls,
    } = aim
    if ((!aimX && !aimY) || !inside(b, view) || !reachable(a, b, Math.min(range, training.sight), walls, aim.personalSight)) return Infinity
    const x = b.x - a.x,
        y = b.y - a.y
    const angle = Math.abs(Math.atan2(x * aimY - y * aimX, x * aimX + y * aimY))
    return angle > halfAngle ? Infinity : (alignment * angle) / halfAngle + ((1 - alignment) * Math.hypot(x, y)) / range
}

export function selectTarget<T extends Candidate>(opponents: readonly T[], aim: Aim, current?: T) {
    let best: T | undefined,
        min = Infinity,
        retained = Infinity,
        distance = Infinity
    for (const b of opponents) {
        const value = score(b, aim)
        if (!Number.isFinite(value)) continue
        if (b === current) retained = value
        const d = Math.hypot(b.x - aim.origin.x, b.y - aim.origin.y)
        if (value < min || (value === min && (d < distance || (d === distance && best && b.id < best.id)))) {
            min = value
            best = b
            distance = d
        }
    }
    return best && retained <= min + aim.margin ? current : best
}

/** Candidate a melee hero may strike without a manual aim: framed, alive, within the basic attack range and in sight. */
export function autoReachable(b: Candidate, aim: Aim) {
    return inside(b, aim.view) && reachable(aim.origin, b, Math.min(aim.range, training.sight), aim.walls, aim.personalSight)
}

/** Keeps the current target while it stays reachable; otherwise the closest one, ties broken by ID. */
export function nearestTarget<T extends Candidate>(opponents: readonly T[], aim: Aim, current?: T) {
    let best: T | undefined,
        distance = Infinity
    for (const b of opponents) {
        if (!autoReachable(b, aim)) continue
        if (b === current) return current
        const d = Math.hypot(b.x - aim.origin.x, b.y - aim.origin.y)
        if (d < distance || (d === distance && best && b.id < best.id)) {
            distance = d
            best = b
        }
    }
    return best
}
