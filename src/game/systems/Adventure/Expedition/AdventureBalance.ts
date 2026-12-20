import type { CharacterLevelScaledStats } from "../../../creature/CreatureProfile"

export function heroFactor(level: number) {
    return level === 1 ? 1 : 1.5 + 0.12 * (level - 2)
}
export function scaleEnemy(u: CharacterLevelScaledStats, floor: number, humans: number, npcs: number, king = false) {
    const extra = 0.7 * (humans - 1) + 0.3 * npcs
    u.baseMaxHealth *= (1 + 0.14 * (floor - 1)) * (1 + extra * (king ? 1 : 0.5))
    const power = 1 + 0.1 * (floor - 1)
    u.baseAttackDamage *= power
    u.baseAbilityPower *= power
}
