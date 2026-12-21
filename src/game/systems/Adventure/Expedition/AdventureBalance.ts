import type { CharacterLevelScaledStats } from "../../../creature/CreatureProfile"

export const curves = {
    A: { first: 100, step: 12, budget: 155, common: 1, strong: 1.5, boss: 80, growth: .12, second: 1.5, gain: .12 },
    B: { first: 100, step: 20, budget: 175, common: 1, strong: 2, boss: 100, growth: .10, second: 1.3, gain: .14 },
}
export const progression = curves.B
export function heroFactor(level: number, curve = progression) {
    return level === 1 ? 1 : curve.second + curve.gain * (level - 2)
}
const enemyPower = (floor: number) => 1 + 0.1 * (floor - 1)

export { royalStrikes, type BossAttack } from "../../MonsterAttacks/MonsterAttackPatterns"

// `enrage` is the health share below which the boss enters its second phase.
export const bossBalance = { size: 1.6, interval: 935, furiousInterval: 560, fury: 1.15, enrage: 0.5 }

export function enemyFactors(floor: number, humans: number, npcs: number, king = false) {
    const health = 1 + 0.7 * (humans - 1) + 0.3 * npcs
    const offense = 1 + 0.10 * (humans - 1) + 0.04 * npcs
    // Ease the opening encounters while the party has neither levels nor equipment.
    const opening = !king && floor === 1 ? 0.65 : 1
    return { hp: opening * (1 + 0.14 * (floor - 1)) * health, power: enemyPower(floor) * opening * offense }
}
export function scaleEnemy(u: CharacterLevelScaledStats, floor: number, humans: number, npcs: number, king = false,
    base: Readonly<CharacterLevelScaledStats> = u) {
    const { hp, power } = enemyFactors(floor, humans, npcs, king)
    u.baseMaxHealth = base.baseMaxHealth * hp
    u.baseAttackDamage = base.baseAttackDamage * power
    u.baseAbilityPower = base.baseAbilityPower * power
}
