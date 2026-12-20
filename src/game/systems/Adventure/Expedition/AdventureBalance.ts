import type { CharacterLevelScaledStats } from "../../../creature/CreatureProfile"

export function heroFactor(level: number) {
    return level === 1 ? 1 : 1.5 + 0.12 * (level - 2)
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

export function scaleEnemy(u: CharacterLevelScaledStats, floor: number, humans: number, npcs: number, king = false) {
    const extra = 0.7 * (humans - 1) + 0.3 * npcs
    u.baseMaxHealth *= (1 + 0.14 * (floor - 1)) * (1 + extra * (king ? 1 : 0.5))
    const power = enemyPower(floor)
    u.baseAttackDamage *= power
    u.baseAbilityPower *= power
}
