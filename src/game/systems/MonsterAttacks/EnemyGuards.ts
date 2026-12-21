import type { Creature } from '../../creature/Creature'
import { skeletonSummons } from '../../creature/monsters/MonsterRoster'
import { bodyExtentsOf } from '../Movement/ArenaBounds'
import { isFreeLanding } from './TowerStrikePlacement'
import type { Point } from './StrikeGeometry'

export const reinforcementLimits = {
    skeleton_necromancer: { active: 1, total: 2 },
    lich: { active: 2, total: 4 },
}

export function guardLimits(name: string) {
    if (name === 'skeleton_necromancer' || name === 'lich') return reinforcementLimits[name]
}

export function permittedGuard(master: string, guard: string, raised: number, living: number) {
    const limits = guardLimits(master)
    return !!limits && skeletonSummons.includes(guard) && guard === 'skeleton' && raised < limits.total && living < limits.active
}

// A lifetime count, independent of how many guards are still visible or alive.
export const guardsRaised = new WeakMap<Creature, number>()

export function unoccupied(owner: Creature, body: Creature, point: Point) {
    const occupied = [owner.team, owner.getEnemyTeam()].flatMap(team => team.getChildren(true, true))
        .filter(other => other !== body && other.health > 0)
        .map(other => ({ x:other.x, y:other.y, extents:bodyExtentsOf(other) }))
    return isFreeLanding(point,bodyExtentsOf(body),{bounds:owner.scene.arenaBounds,occupied,spacing:2})
}

/** Deterministic rings, with a sweep from the caster so guards cannot cross closed doors. */
export function guardPosition(master: Creature, guard: Creature) {
    for (const radius of [52, 80, 108]) {
        for(let i=0;i<12;i++) {
            const angle = Math.PI*i/6
            const p = {x:master.x+radius*Math.cos(angle), y:master.y+radius*Math.sin(angle)}
            if (master.control && !master.control.guardClear?.(guard,p)) continue
            if (unoccupied(master,guard,p)) return p
        }
    }
}
