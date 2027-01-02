import type { Creature } from "../Creature"
import { bodyExtentsOf } from "../../systems/Movement/ArenaBounds"
import { contactDistance } from "../../systems/MonsterAttacks/TowerStrikePlacement"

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
export function markVictim(u: Creature, bound?: string, marked?: Creature) {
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
        if (t === marked) return t
        if (!victim || t.health * victim.maxHealth < victim.health * t.maxHealth) victim = t
    }
    return victim
}

/** Only losing eligibility releases the mark. A blocked landing still allows the dagger. */
export function strikeDestination(u: Creature, marked?: Creature, group?: string) {
    if (u.scene.usesBoard === false && !group) return
    const victim = markVictim(u,group,marked)
    if (victim) return { victim, point: destination(u,victim,victim) }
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
    const goal = victim && bodyExtentsOf(victim)
    const directions = [0,1,-1,2,-2,3,-3,4,-4,5,-5,6,-6,7,-7,8].map(i => {
        const a = angle + i*Math.PI/8
        return { a, contact: goal ? contactDistance(a,ext,goal,0) : 0 }
    })
    // Search just outside the perimeter, up to half a caster's width farther out.
    // Returning instead searches from the original position towards the current one.
    const limit = goal ? (ext.left+ext.right)/2 : Math.max(96,Math.hypot(u.x-centre.x,u.y-centre.y))
    for (let extra=goal ? 0 : 4; extra<=limit; extra+=4) {
        for (const {a,contact} of directions) {
            const r = contact + extra
            const p = {x:centre.x+r*Math.cos(a),y:centre.y+r*Math.sin(a)}
            if (safe(p)) return p
        }
    }
    if (!goal) return

    // Narrow gaps can lie entirely between rays. Intersect the edges of the
    // occupied rectangles expanded by the caster's footprint, near the victim.
    const left = centre.x-goal.left-ext.right-limit
    const right = centre.x+goal.right+ext.left+limit
    const top = centre.y-goal.top-ext.bottom-limit
    const bottom = centre.y+goal.bottom+ext.top+limit
    const xs = new Set([centre.x]), ys = new Set([centre.y])
    if (bounds) {
        xs.add(bounds.left+ext.left).add(bounds.right-ext.right)
        ys.add(bounds.top+ext.top).add(bounds.bottom-ext.bottom)
    }
    const addEdges = (x1:number, y1:number, x2:number, y2:number) => {
        if (x2+ext.left<left || x1-ext.right>right || y2+ext.top<top || y1-ext.bottom>bottom) return
        xs.add(x1-ext.right).add(x2+ext.left)
        ys.add(y1-ext.bottom).add(y2+ext.top)
    }
    for (const {t,e} of occupied) addEdges(t.x-e.left,t.y-e.top,t.x+e.right,t.y+e.bottom)
    const walls = u.control?.obstacles
    if (walls) {
        // Include walls touched by the body even when its anchor is outside the wall.
        const nearby = "nearby" in walls
            ? walls.nearby({x:left-ext.left,y:top-ext.top}, {x:right+ext.right,y:bottom+ext.bottom})
            : walls
        for (const w of nearby) addEdges(w.x,w.y,w.x+w.width,w.y+w.height)
    }
    let best: Point | undefined
    let bestTurn = Infinity
    for (const x of xs) for (const y of ys) {
        if (x<left || x>right || y<top || y>bottom) continue
        const dx=x-centre.x, dy=y-centre.y
        const a=Math.atan2(dy,dx)
        const turn=Math.abs(Math.atan2(Math.sin(a-angle),Math.cos(a-angle)))
        if (turn>=bestTurn || Math.hypot(dx,dy)>contactDistance(a,ext,goal,0)+limit) continue
        if (safe({x,y})) {
            best={x,y}
            bestTurn=turn
        }
    }
    return best
}
