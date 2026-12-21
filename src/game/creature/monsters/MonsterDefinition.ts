import type { Game } from "../../scenes/Game"
import { computeCR, type StatsLike } from "../../tools/ChallengeRating"
import { resolveCreatureProfile, type CreatureProfile } from "../CreatureProfile"
import type { Monster } from "./Monster"

export type MonsterClass = new (scene: Game) => Monster

/** How a species joins Tower encounters: every draw, or boss floors only. */
export type TowerRole = "common" | "boss"

/** Base stats the challenge rating reads. */
export function statsLikeOf(stats: StatsLike): StatsLike {
    return {
        baseMaxHealth: stats.baseMaxHealth,
        baseArmor: stats.baseArmor,
        baseAttackDamage: stats.baseAttackDamage,
        baseAttackSpeed: stats.baseAttackSpeed,
        baseCritChance: stats.baseCritChance,
        baseCritDamageMultiplier: stats.baseCritDamageMultiplier,
        baseAttackRange: stats.baseAttackRange,
        baseSpeed: stats.baseSpeed,
    }
}

/**
 * Lightweight view of a registered monster: profile, base stats and challenge rating,
 * without building the combatant. The CR is cached until `invalidateChallengeRating`.
 */
export class MonsterDefinition {
    private resolvedProfile?: Readonly<CreatureProfile>
    private cachedChallengeRating?: number

    constructor(
        readonly name: string,
        readonly ctor: MonsterClass,
        readonly normal: boolean,
        readonly towerRole?: TowerRole
    ) {}

    get profile(): Readonly<CreatureProfile> {
        this.resolvedProfile ??= Object.freeze(resolveCreatureProfile(this.ctor))
        return this.resolvedProfile
    }

    /** Fresh copy of the base stats a new monster of this kind starts with. */
    stats(): CreatureProfile {
        return { ...this.profile }
    }

    /** Scale cap the instantiated monster applies when it grows (`Monster.maxScale`). */
    get maxScale(): number | undefined {
        return (this.ctor as unknown as { maxScale?: number }).maxScale
    }

    get challengeRating(): number {
        this.cachedChallengeRating ??= computeCR(statsLikeOf(this.profile))
        return this.cachedChallengeRating
    }

    invalidateChallengeRating(): void {
        this.cachedChallengeRating = undefined
    }
}
