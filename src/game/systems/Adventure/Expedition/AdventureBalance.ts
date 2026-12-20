import type { CharacterLevelScaledStats } from "../../../creature/CreatureProfile"

export function heroFactor(level: number) {
    return level === 1 ? 1 : 1.5 + 0.12 * (level - 2)
}
const enemyPower = (floor: number) => 1 + 0.1 * (floor - 1)

export const royalStrikes = [
    { name: "Golpe real", shape: "circles", radius: 88, duration: 850, basic: true, factor: 2.4 },
    { name: "Decreto do Rei", shape: "cone", radius: 174, duration: 1100, basic: false, factor: 2 },
    { name: "Sepultura profana", shape: "circles", radius: 62, duration: 1500, basic: false, factor: 2.4 },
    { name: "Execução real", shape: "strip", radius: 43, duration: 950, basic: false, factor: 2.2 },
] as const

export const royalDamageLimit = (floor: number) => 180 * enemyPower(floor)

export function scaleEnemy(u: CharacterLevelScaledStats, floor: number, humans: number, npcs: number, king = false) {
    const extra = 0.7 * (humans - 1) + 0.3 * npcs
    u.baseMaxHealth *= (1 + 0.14 * (floor - 1)) * (1 + extra * (king ? 1 : 0.5))
    const power = enemyPower(floor)
    u.baseAttackDamage *= power
    u.baseAbilityPower *= power
}
