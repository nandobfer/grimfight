import type { Creature } from "../Creature"
import { bodyExtentsOf } from "../../systems/Movement/ArenaBounds"

export const rites = { hidden: 500, exposed: 300, initialMana: 30, ad: 3, ap: 1.5 }
export type Point = { x: number; y: number }
export type RitePhase = "hidden" | "exposed"
export const position = ({x,y}: Point) => ({x,y})
export const riteDamage = (u: {attackDamage:number; abilityPower:number}) => u.attackDamage * rites.ad + u.abilityPower * rites.ap
export const groupOf = (u: Creature) => u.master?.control?.encounterGroup ?? u.control?.encounterGroup
export function vulnerable(t: Creature) {
    return t.active && t.health > 0 && t.canBeTargeted && !t.isInvulnerable
}
export function eligibleVictim(u: Creature, t: Creature) {
    if (!vulnerable(t)) return false
    if (u.scene.usesBoard !== false) return true
    return !!(t.visible && u.control?.clearLine(u,t) && u.control.ritesCandidate?.(t) !== false)
}
export function markVictim(u: Creature, bound?: string) {
    const enemies = u.getEnemyTeam().getChildren(true,true)
    const adventure = u.scene.usesBoard === false
    const eligible = enemies.filter(t => eligibleVictim(u,t))
    let group = bound
    if (adventure && !group) {
        let nearest = Infinity
        for (const t of eligible) {
            const id = groupOf(t)
            if (!id || !(t.control?.engaged || t.master?.control?.engaged || t === u.target)) continue
            const distance = Math.hypot(t.x-u.x,t.y-u.y)
            if (t === u.target) { group = id; break }
            if (distance < nearest) { nearest = distance; group = id }
        }
        if (!group) return
    }
    let victim: Creature | undefined
    for (const t of eligible) {
        if (adventure && groupOf(t) !== group) continue
        if (!victim || t.health * victim.maxHealth < victim.health * t.maxHealth) victim = t
    }
    return victim
}

/** Keep the mark first, then try the lowest health fractions in stable team order. */
export function strikeDestination(u: Creature, marked?: Creature, group?: string) {
    const candidates = u.getEnemyTeam().getChildren(true,true)
        .filter(t => (u.scene.usesBoard !== false || groupOf(t) === group) && eligibleVictim(u,t))
    candidates.sort((a,b) => a === marked ? -1 : b === marked ? 1 : a.health*b.maxHealth - b.health*a.maxHealth)
    for (const victim of candidates) {
        const point = destination(u,victim,victim)
        if (point) return { victim, point }
    }
}

/** Search in world coordinates; never change the preparation cell. */
export function destination(u: Creature, centre: Point, victim?: Creature) {
    const occupied = [...u.team.getChildren(true,true), ...u.getEnemyTeam().getChildren(true,true)]
        .filter(t => t !== u && t.active && t.health > 0)
        .map(t => ({t, e:bodyExtentsOf(t)}))
    const ext = bodyExtentsOf(u)
    const bounds = u.scene.arenaBounds
    const safe = (p: Point) => {
        if (bounds && (p.x-ext.left < bounds.left || p.x+ext.right > bounds.right ||
            p.y-ext.top < bounds.top || p.y+ext.bottom > bounds.bottom)) return false
        if (u.control?.ritesPath && !u.control.ritesPath(p)) return false
        if (victim && u.control && !u.control.clearLine(p,victim)) return false
        return occupied.every(({t,e}) => {
            return p.x+ext.right <= t.x-e.left || p.x-ext.left >= t.x+e.right ||
                p.y+ext.bottom <= t.y-e.top || p.y-ext.top >= t.y+e.bottom
        })
    }
    if (!victim && safe(centre)) return centre
    const angle = victim ? {up:Math.PI/2,down:-Math.PI/2,left:0,right:Math.PI}[victim.facing] : Math.atan2(u.y-centre.y,u.x-centre.x)
    const limit = victim ? 82 : Math.max(96,Math.hypot(u.x-centre.x,u.y-centre.y))
    for (let r=victim ? 42 : 4; r<=limit; r+=4) {
        for (const i of [0,1,-1,2,-2,3,-3,4,-4,5,-5,6,-6,7,-7,8]) {
            const a = angle + i*Math.PI/8
            const p = {x:centre.x+r*Math.cos(a),y:centre.y+r*Math.sin(a)}
            if (safe(p)) return p
        }
    }
}
