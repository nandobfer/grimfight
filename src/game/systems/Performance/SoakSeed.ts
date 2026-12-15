/**
 * Fixed randomness for the soak script. Encounter composition is already seeded
 * per floor, but enemy items (and other picks while the floor is built) come from
 * Phaser's global RND. Re-seeding it before every rebuild of the base floor gives
 * each round the same encounter, items included; the caller saves and restores
 * the RND state around the session so the player's run randomness is untouched.
 */

export interface SeedableRandom {
    sow(seeds: string[]): void
    state(state?: string): string
}

export function soakEncounterSeed(baseFloor: number): string {
    return `grimfight-soak-floor-${baseFloor}`
}

export function reseedForSoak(rng: SeedableRandom, baseFloor: number): void {
    rng.sow([soakEncounterSeed(baseFloor)])
}
