/**
 * Which of the two attack animations (`attacking1`/`attacking2`) a creature plays next. A purely
 * visual choice: it alternates per creature and never draws from the shared gameplay RNG
 * (`Phaser.Math.RND`), which also rolls loot, items and combat results, so playing an attack can
 * never shift those draws.
 */
export const ATTACK_VARIANTS = ["attacking1", "attacking2"] as const

export type AttackVariant = (typeof ATTACK_VARIANTS)[number]

/** The variant of the attack played after `played` attacks of the same creature. */
export function attackVariantAt(played: number): AttackVariant {
    const count = ATTACK_VARIANTS.length
    return ATTACK_VARIANTS[((Math.trunc(played) % count) + count) % count]
}
