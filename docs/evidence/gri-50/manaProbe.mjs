// Mana/cast timing probe of megumin-check.mjs. Self-contained functions: the script sends
// `installManaProbe` to the page by its source, and __tests__/evidence/MeguminManaProbe.test.ts
// exercises the same code against a fake creature.

/**
 * Wraps `gainMana` and `startCastingAbility` of a creature. Records the step on which the mana bar
 * filled (the first `gainMana` call that took it from below full to full) and, on the entry into
 * `startCastingAbility` (which empties the mana before `castAbility`), keeps that step. A cast that
 * starts inside the very `gainMana` call that filled the bar gets the current step; a later call
 * with the bar already full never replaces the step on which it filled.
 */
export function installManaProbe(creature, currentStep) {
    let fullManaStep = null
    let filling = false
    let castEntry = null
    const gainMana = creature.gainMana.bind(creature)
    creature.gainMana = (...args) => {
        const outer = filling
        filling = creature.mana < creature.maxMana
        try {
            return gainMana(...args)
        } finally {
            filling = outer
            if (fullManaStep === null && creature.mana >= creature.maxMana) fullManaStep = currentStep()
        }
    }
    const startCasting = creature.startCastingAbility.bind(creature)
    creature.startCastingAbility = (...args) => {
        const filledNow = filling && creature.mana >= creature.maxMana ? currentStep() : null
        castEntry = {
            step: currentStep(),
            fullManaStep: fullManaStep ?? filledNow,
            mana: { value: Math.round(creature.mana), max: Math.round(creature.maxMana) },
        }
        fullManaStep = null
        return startCasting(...args)
    }
    return {
        takeCastEntry() {
            const entry = castEntry
            castEntry = null
            return entry
        },
    }
}

/** Problems of one cast: mana not full, the effect after the cast entry, or the cast after the bar filled. */
export function castTimingProblems(cast) {
    const problems = []
    if (!cast.mana || cast.mana.value < cast.mana.max) problems.push(`Explosion cast outside a full mana bar (${JSON.stringify(cast.mana)})`)
    if (cast.castEntryStep !== cast.step) problems.push(`Explosion on step ${cast.step}, cast started on step ${cast.castEntryStep}`)
    if (cast.fullManaStep === null || cast.fullManaStep === undefined || cast.step - cast.fullManaStep > 1) problems.push(`Explosion on step ${cast.step}, mana full since step ${cast.fullManaStep}`)
    return problems
}
