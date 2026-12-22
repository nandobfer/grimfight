import type { Creature } from '../../creature/Creature'
import { bodyExtentsOf, clampBodyInsideArena, type ArenaBounds, type BodyExtents } from "../Movement/ArenaBounds"
import { lanes, type BossAttack } from "./MonsterAttackPatterns"
import type { Point, Strike } from "./StrikeGeometry"
import { TOWER_RANGE_UNIT, towerBossBalance, towerStrikeWarning } from "./TowerMonsterBalance"

/**
 * Board geometry of the Tower abilities (Phaser-free): where a strike lands, how far a charge
 * runs and where a leap may end. Everything is decided from the arena walls and the positions
 * at the announcement; the resolver later reads only the returned strike.
 */

/** A creature's position with the reach of its scaled, offset Arcade body. */
export interface PlacedBody extends Point {
    extents: BodyExtents
}

export interface PlacementWorld {
    bounds?: ArenaBounds
    /** Bodies of every other creature that blocks a landing. */
    occupied: readonly PlacedBody[]
    /** Minimum gap left between the landing body and any occupied body. */
    spacing: number
}

export function arenaOf(owner: Creature): ArenaBounds | undefined {
    const bounds = owner.scene.arenaBounds
    return bounds && Number.isFinite(bounds.left) ? bounds : undefined
}

const LANDING_GAP = 2
export const placedBody = (unit: Creature): PlacedBody => ({ x: unit.x, y: unit.y, extents: bodyExtentsOf(unit) })

/** Read both teams again on impact: the announced landing may now be occupied. */
export function landingWorld(owner: Creature): PlacementWorld {
    const occupied: PlacedBody[] = []
    for (const team of [owner.getEnemyTeam(), owner.team]) {
        for (const unit of (team?.getChildren(true, true) ?? []) as Creature[]) if (unit !== owner && unit.active) occupied.push(placedBody(unit))
    }
    return { bounds: arenaOf(owner), occupied, spacing: LANDING_GAP }
}

/** Whether two bodies standing on their positions come closer than `gap` on both axes. */
export function bodiesOverlap(a: Point, ea: BodyExtents, b: PlacedBody, gap = 0): boolean {
    const eb = b.extents
    return a.x - ea.left < b.x + eb.right + gap - 1e-6 && b.x - eb.left < a.x + ea.right + gap - 1e-6 && a.y - ea.top < b.y + eb.bottom + gap - 1e-6 && b.y - eb.top < a.y + ea.bottom + gap - 1e-6
}

/**
 * Shortest distance from the goal along `angle` at which the landing body clears the goal's body
 * by `gap`: the boxes only need to separate on one axis, each axis using the facing extents.
 */
export function contactDistance(angle: number, landing: BodyExtents, goal: BodyExtents, gap: number): number {
    const c = Math.cos(angle)
    const s = Math.sin(angle)
    const along = (component: number, ahead: number, behind: number) => (Math.abs(component) < 1e-9 ? Infinity : (ahead + behind + gap) / Math.abs(component))
    const dx = c > 0 ? along(c, landing.left, goal.right) : along(c, landing.right, goal.left)
    const dy = s > 0 ? along(s, landing.top, goal.bottom) : along(s, landing.bottom, goal.top)
    return Math.min(dx, dy) + 1e-3
}

const inside = (p: Point, extents: BodyExtents, bounds?: ArenaBounds) => {
    if (!bounds) return true
    const clamped = clampBodyInsideArena(p.x, p.y, extents, bounds)
    return Math.abs(clamped.x - p.x) < 1e-6 && Math.abs(clamped.y - p.y) < 1e-6
}

/** Whether a body standing on `p` fits the walls and overlaps no other body. */
export function isFreeLanding(p: Point, extents: BodyExtents, world: PlacementWorld): boolean {
    return inside(p, extents, world.bounds) && world.occupied.every((o) => !bodiesOverlap(p, extents, o, world.spacing))
}

/**
 * The free landing next to `goal` closest to the approach side (`from`), trying the contact point
 * first and then a ring around the goal in a fixed order. Undefined when nothing is free.
 */
export function freeLanding(goal: PlacedBody, from: Point, extents: BodyExtents, world: PlacementWorld, reachable?: (p: Point) => boolean): Point | undefined {
    const approach = Math.atan2(from.y - goal.y, from.x - goal.x)
    const candidates: Point[] = []
    for (const ring of [1, 1.5]) {
        for (let k = 0; k < 8; k++) {
            const turn = k === 0 ? 0 : (Math.ceil(k / 2) * (k % 2 ? 1 : -1) * Math.PI) / 4
            const angle = approach + turn
            // Contact along this direction, from the facing extents of both bodies.
            const d = contactDistance(angle, extents, goal.extents, world.spacing) * ring
            const raw = { x: goal.x + Math.cos(angle) * d, y: goal.y + Math.sin(angle) * d }
            candidates.push(world.bounds ? clampBodyInsideArena(raw.x, raw.y, extents, world.bounds) : raw)
        }
    }
    return candidates.find((p) => isFreeLanding(p, extents, world) && (!reachable || reachable(p)))
}

/** Farthest candidate, ties broken by id so the choice never depends on group order. */
export function farthest<T extends Point & { id: string }>(from: Point, candidates: readonly T[]): T | undefined {
    let best: T | undefined
    let bestDistance = -Infinity
    for (const c of candidates) {
        const d = Math.hypot(c.x - from.x, c.y - from.y)
        if (d > bestDistance + 1e-6 || (Math.abs(d - bestDistance) <= 1e-6 && best && c.id < best.id)) {
            best = c
            bestDistance = d
        }
    }
    return best
}

export interface StrikeCaster extends Point {
    extents: BodyExtents
}

const unit = (n: number) => n * TOWER_RANGE_UNIT

/** Lane sizes fitted to the arena: the parallel lanes always leave free corridors between them. */
export function towerLaneSpan(bounds: ArenaBounds | undefined, caster: Point) {
    const width = bounds ? bounds.right - bounds.left : unit(6)
    const height = bounds ? bounds.bottom - bounds.top : unit(6)
    const center = bounds ? { x: (bounds.left + bounds.right) / 2, y: (bounds.top + bounds.bottom) / 2 } : { x: caster.x, y: caster.y }
    const spacing = Math.min(width, height) / 3
    return {
        center,
        span: { span: Math.max(width, height) / 2, spacing, rageOffset: spacing / 2, reach: unit(towerBossBalance.chargeReach) },
        maxRadius: (spacing * (1 - towerBossBalance.laneGap)) / 2,
    }
}

/**
 * The Tower version of a boss strike, aimed from the caster at the ordered targets (nearest
 * first). Reach, radius and number of centers are fitted to the board; the shape and the flags
 * come from the strike itself. Undefined when the strike cannot be placed (a charge against a wall).
 */
export function buildTowerStrike(
    attack: BossAttack,
    kind: number,
    caster: StrikeCaster,
    targets: readonly Point[],
    bounds: ArenaBounds | undefined,
    cycle: number,
): Strike | undefined {
    const first = targets[0]
    if (!first) return undefined
    const origin = { x: caster.x, y: caster.y }
    const angle = Math.atan2(first.y - origin.y, first.x - origin.x)
    const duration = towerStrikeWarning(attack)
    const base = { kind, name: attack.name, shape: attack.shape, origin, angle, duration, remaining: duration, preparation: attack.preparation, solar: attack.solar }
    if (attack.shape === "cone") return { ...base, points: [origin], length: 0, radius: Math.min(attack.radius, unit(towerBossBalance.coneReach)) }
    if (attack.shape === "circles") {
        const spikes = !!attack.spikes
        if (attack.centers === "origin")
            return { ...base, spikes, points: [origin], length: 0, radius: Math.min(attack.radius, unit(towerBossBalance.coneReach)) }
        const points = targets.slice(0, towerBossBalance.targetedCircles).map(({ x, y }) => ({ x, y }))
        return { ...base, spikes, points, length: 0, radius: Math.min(attack.radius, unit(towerBossBalance.targetedRadius)) }
    }
    if (attack.layout) {
        const fit = towerLaneSpan(bounds, origin)
        const radius = Math.min(attack.radius, fit.maxRadius)
        const strike: Strike = { ...base, points: [origin], length: 0, radius }
        strike.lanes = lanes(strike, fit.center, attack.layout === "grid", false, cycle, !!attack.wide, fit.span)
        return strike
    }
    // A charge runs toward the target and stops where the body would leave the arena.
    const reach = Math.min(attack.length, unit(towerBossBalance.chargeReach))
    let length = 0
    while (length < reach) {
        const next = Math.min(length + 4, reach)
        const p = { x: origin.x + next * Math.cos(angle), y: origin.y + next * Math.sin(angle) }
        if (!inside(p, caster.extents, bounds)) break
        length = next
    }
    if (length <= 0) return undefined
    const end = { x: origin.x + length * Math.cos(angle), y: origin.y + length * Math.sin(angle) }
    return { ...base, points: [end], length, radius: attack.radius }
}
