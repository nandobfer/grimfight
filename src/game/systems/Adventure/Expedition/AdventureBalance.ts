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

/** Crowd control a boss strike applies to every survivor it hits. */
export type BindKind = import("../AdventureSpeciesAbility").BindKind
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
    | { shape: "circles"; centers: "origin" | "targets"; spikes?: boolean; control?: BindKind }
    | { shape: "cone" }
    | { shape: "strip"; length: number; arenaLimit: number; charge: boolean; layout?: 'grid'|'fan'; wide?: boolean }
)

// `enrage` is the health share below which the boss enters its second phase.
export const bossBalance = { size: 1.6, interval: 935, furiousInterval: 560, fury: 1.15, enrage: 0.5 }

export const royalStrikes = [
    { name: "Golpe real", shape: "circles", centers: "origin", radius: 97, duration: 680, approach: 92, animation: "attacking1",
        basic: true, attribute: "attackDamage", factor: 4.8 },
    { name: "Decreto do Rei", shape: "cone", radius: 191, duration: 880, approach: 156, animation: "attacking2",
        basic: false, attribute: "abilityPower", factor: 4 },
    { name: "Sepultura profana", shape: "circles", centers: "targets", spikes: true, radius: 68, duration: 1200, animation: "casting",
        basic: false, attribute: "abilityPower", factor: 4.8 },
    { name: "Execução real", shape: "strip", length: 396, arenaLimit: 218, charge: true, radius: 47, duration: 760, animation: "attacking1",
        basic: false, attribute: "abilityPower", factor: 4.4 },
] as const satisfies readonly BossAttack[]

/**
 * Procedural boss composition. Specials grow from `opening` to `full` between `rampFrom`
 * and `rampTo`; strikes of the dungeon's own theme weigh `local` against `foreign`.
 */
export const bossComposition = { opening: 2, full: 3, rampFrom: 4, rampTo: 9, local: 3, foreign: 1 }

/**
 * Promotion of a species to a floor boss. Each stat moves toward the reference of the
 * original bosses by the species' ratio to a common monster, softened by `spread` and
 * clamped to the range, so frail, sturdy, fast and offensive species stay recognisable.
 * `lineage` divides the health of species whose encounter spawns more of the same body.
 */
export const bossPromotion = {
    spread: 0.35,
    common: { baseMaxHealth: 300, baseAttackDamage: 30, baseAbilityPower: 50 },
    health: [0.8, 1.2],
    offense: [0.8, 1.25],
    lineage: { slime: 0.55, skeleton_necromancer: 0.85 } as Readonly<Record<string, number>>,
} as const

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
