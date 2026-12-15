export const CREATURE_RAGE_FULL_DAMAGE_FRACTION = 0.45

export function calculateRageFromDamageTaken(damageTaken: number, maxHealth: number, maxRage: number): number {
    if (damageTaken <= 0 || maxHealth <= 0 || maxRage <= 0) return 0
    return Math.max(0, (damageTaken / maxHealth) * (maxRage / CREATURE_RAGE_FULL_DAMAGE_FRACTION))
}

/**
 * Resource (mana/energy) gained over a frame. `deltaMs` is combat (simulated) time,
 * so regeneration follows the game speed like timers and physics do.
 */
export function calculateResourceRegen(perSecond: number, deltaMs: number): number {
    if (!Number.isFinite(perSecond) || !Number.isFinite(deltaMs) || deltaMs <= 0) return 0
    return perSecond * (deltaMs / 1000)
}
