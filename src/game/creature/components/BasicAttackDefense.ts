/** A result belongs to one eligible primary contact. Undefined passes through. */
export type BasicAttackDefense = { kind: "dodge" } | { kind: "parry"; percent: number }

/** Only the primary damage is reduced. A dodge has already ended contact. */
export function afterParry(damage: number, defense: Extract<BasicAttackDefense, { kind: "parry" }> | undefined) {
    return defense ? damage * (100 - defense.percent) / 100 : damage
}
