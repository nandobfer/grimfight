import type { Point, Strike } from './StrikeGeometry'

type LairCommon = 'drake' | 'kobold_raider' | 'kobold_bomber'
export const lairCommon = (name:string):name is LairCommon => name==='kobold_raider'||name==='drake'||name==='kobold_bomber'

/** Copy both endpoints at announcement. */
export function dragonStrike(species: LairCommon, caster: Point, target: Point,
    radius: number, duration: number, name: string): Strike {
    const origin = { x: caster.x, y: caster.y }
    const dx = target.x - origin.x, dy = target.y - origin.y
    const blast = species === 'kobold_bomber'
    return {
        kind: 0, name, origin, points: [{ x: target.x, y: target.y }], angle: Math.atan2(dy, dx),
        dragonArt: blast ? 'blast' : species==='drake' ? 'breath' : 'thrust',
        shape: blast ? 'circles' : 'strip', length: blast ? 0 : Math.hypot(dx, dy),
        radius, duration, remaining: duration,
    }
}
