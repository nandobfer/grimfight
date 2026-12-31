/** Gold charged by the player's paid store reroll (free refreshes cost nothing). */
export const PAID_REROLL_COST = 2

/** Store slot layout: some offers stay uniform, the rest follow the team's affinity. */
export const STORE_OFFER_COUNT = 5
export const STORE_UNIFORM_OFFER_COUNT = 3
export const STORE_INFLUENCED_OFFER_COUNT = STORE_OFFER_COUNT - STORE_UNIFORM_OFFER_COUNT

/** Weight of a candidate with no affinity, evolution or ownership bonus. */
export const STORE_BASE_WEIGHT = 1
/** Weight added for each shared trait, next-stage completion and owned copy. */
export const STORE_SHARED_TRAIT_WEIGHT = 0.5
export const STORE_STAGE_COMPLETION_WEIGHT = 0.5
export const STORE_OWNED_WEIGHT = 0.5

/** Extra influence of a shared trait that still has a stage to reach, scaled by distinct members. */
export const STORE_GROUP_INFLUENCE_WEIGHT = 0.25

/** Pseudo-random distribution: direction chance after consecutive updates without a relevant offer. */
export const STORE_PRD_CHANCES: readonly number[] = [0.2, 0.35, 0.5, 0.7, 0.9, 1]
export const STORE_PRD_MAX_MISSES = STORE_PRD_CHANCES.length - 1
