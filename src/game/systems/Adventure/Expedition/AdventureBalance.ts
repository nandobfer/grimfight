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

export type BossAttack = {
    name: string
    radius: number
    duration: number
    approach?: number
    animation: "attacking1" | "attacking2" | "casting"
    basic: boolean
    attribute: "attackDamage" | "abilityPower"
    factor: number
    limit?: (floor: number) => number
} & (
    | { shape: "circles"; centers: "origin" | "targets"; spikes?: boolean }
    | { shape: "cone" }
    | { shape: "strip"; length: number; arenaLimit: number; charge: boolean }
)

export const royalDamageLimit = (floor: number) => 180 * enemyPower(floor)

export const royalStrikes = [
    { name: "Golpe real", shape: "circles", centers: "origin", radius: 88, duration: 850, approach: 78, animation: "attacking1",
        basic: true, attribute: "attackDamage", factor: 2.4, limit: royalDamageLimit },
    { name: "Decreto do Rei", shape: "cone", radius: 174, duration: 1100, approach: 142, animation: "attacking2",
        basic: false, attribute: "abilityPower", factor: 2, limit: royalDamageLimit },
    { name: "Sepultura profana", shape: "circles", centers: "targets", spikes: true, radius: 62, duration: 1500, animation: "casting",
        basic: false, attribute: "abilityPower", factor: 2.4, limit: royalDamageLimit },
    { name: "Execução real", shape: "strip", length: 360, arenaLimit: 218, charge: true, radius: 43, duration: 950, animation: "attacking1",
        basic: false, attribute: "abilityPower", factor: 2.2, limit: royalDamageLimit },
] as const satisfies readonly BossAttack[]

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
