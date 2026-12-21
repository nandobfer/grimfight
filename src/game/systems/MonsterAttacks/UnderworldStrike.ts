import type { Creature } from "../../creature/Creature"
import type { Point, Strike } from "./StrikeGeometry"
import { applyStrikeImpact } from "./StrikeResolver"
import { towerCommonAbilities } from "./TowerMonsterBalance"

export function underworldStrike(owner: Creature, target: Point, adventure: boolean): Strike | undefined {
    const n = owner.name
    if (n !== "infernal_brute" && n !== "wraith") return
    const brute = n === "infernal_brute"
    const { radius, warning } = towerCommonAbilities[n]
    const duration = adventure ? 1100 : warning
    const origin = { x: owner.x, y: owner.y }
    return { kind: 0, name: owner.abilityName, duration, remaining: duration, origin, radius, length: 0,
        shape: brute ? "cone" : "circles", points: [brute ? origin : {x:target.x,y:target.y}],
        angle: Math.atan2(target.y-owner.y,target.x-owner.x) }
}

export function resolveUnderworld(owner: Creature, s: Strike, targets: readonly Creature[], clear: (t:Creature)=>boolean) {
    const n = owner.name
    if (n !== "infernal_brute" && n !== "wraith") return
    const raw = owner.attackDamage * towerCommonAbilities[n].attackDamageRatio
    applyStrikeImpact(owner, s, targets, {
        type: "normal", requireCaster: true,
        accepts: t => t.active && t.health > 0 && !t.isInvulnerable && clear(t),
        roll: () => ({ value: raw, crit: false }),
        afterHit: () => { if (n === "wraith" && owner.active && owner.health > 0) owner.heal(raw * 0.35) },
    })
}
