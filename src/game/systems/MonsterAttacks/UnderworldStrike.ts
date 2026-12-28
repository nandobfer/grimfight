import { dragonStrike } from './DragonStrike'
import type { Creature } from "../../creature/Creature"
import type { Point, Strike } from "./StrikeGeometry"
import { applyStrikeImpact } from "./StrikeResolver"
import { towerCommonAbilities } from "./TowerMonsterBalance"

export const crawlerReach = 142
export const areaSpecies = ['kobold_raider','drake','kobold_bomber','infernal_brute','wraith','celestial_sentinel','solar_construct','void_watcher','abyssal_crawler'] as const
export const usesAreaStrike = (name: string): name is typeof areaSpecies[number] => (areaSpecies as readonly string[]).includes(name)

export function underworldStrike(owner: Creature, target: Point, adventure: boolean): Strike | undefined {
    const n = owner.name
    if (!usesAreaStrike(n)) return
    const brute = n === "infernal_brute" || n === 'celestial_sentinel'
    const beam = n === 'solar_construct', charge = n === 'abyssal_crawler'
    const { radius, warning } = towerCommonAbilities[n]
    const duration = adventure ? (charge ? 650 : 1100) : warning
    if (n === 'drake' || n === 'kobold_raider' || n === 'kobold_bomber')
        return dragonStrike(n, owner, target, radius, warning, owner.abilityName)
    const origin = { x: owner.x, y: owner.y }
    const length = beam || charge ? Math.hypot(target.x-owner.x,target.y-owner.y) : 0
    if (charge && length > crawlerReach) return
    return { kind: 0, name: owner.abilityName, duration, remaining: duration, origin, radius, length,
        solar: beam, shape: beam || charge ? "strip" : brute ? "cone" : "circles", points: [brute ? origin : {x:target.x,y:target.y}],
        angle: Math.atan2(target.y-owner.y,target.x-owner.x) }
}

export function resolveUnderworld(owner: Creature, s: Strike, targets: readonly Creature[], clear: (t:Creature)=>boolean, victims?:Set<Creature>) {
    const n = owner.name
    if (!usesAreaStrike(n)) return
    const raw = owner.attackDamage * towerCommonAbilities[n].attackDamageRatio
    applyStrikeImpact(owner, s, targets, {
        type: "normal", requireCaster: true,
        accepts: t => t.active && t.health > 0 && !t.isInvulnerable && clear(t),
        roll: () => ({ value: raw, crit: false }),
        afterHit: target => {
            victims?.add(target)
            if (n === "wraith" && owner.active && owner.health > 0) owner.heal(raw * 0.35)
        },
    })
}
