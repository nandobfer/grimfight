import { describe, expect, it } from "vitest"
import { castTimingProblems, installManaProbe } from "../../docs/evidence/gri-50/manaProbe.mjs"

/** Minimal creature: `gainMana` may start the cast as soon as the bar is full, which empties it. */
function fakeCreature(castWhenFull: boolean) {
    const creature = {
        mana: 0,
        maxMana: 100,
        castWhenFull,
        gainMana(amount: number) {
            creature.mana = Math.min(creature.maxMana, creature.mana + amount)
            if (creature.castWhenFull && creature.mana >= creature.maxMana) creature.startCastingAbility()
        },
        startCastingAbility() {
            creature.mana = 0
        },
    }
    return creature
}

function castOn(step: number, entry: ReturnType<ReturnType<typeof installManaProbe>["takeCastEntry"]>) {
    return { step, castEntryStep: entry?.step ?? null, fullManaStep: entry?.fullManaStep ?? null, mana: entry?.mana ?? null }
}

describe("Megumin evidence mana probe", () => {
    it("keeps the step of the gain that filled the bar and started the cast", () => {
        let step = 0
        const creature = fakeCreature(true)
        const probe = installManaProbe(creature, () => step)
        step = 191
        creature.gainMana(60)
        step = 192
        creature.gainMana(60)
        const entry = probe.takeCastEntry()
        expect(entry).toMatchObject({ step: 192, fullManaStep: 192, mana: { value: 100, max: 100 } })
        expect(castTimingProblems(castOn(192, entry))).toEqual([])
    })

    it("does not move the fill step to a later call made with the bar already full", () => {
        let step = 0
        const creature = fakeCreature(false)
        const probe = installManaProbe(creature, () => step)
        step = 192
        creature.gainMana(150)
        // A regression delays the cast to a later gain, made with the bar already full.
        creature.castWhenFull = true
        step = 195
        creature.gainMana(10)
        const entry = probe.takeCastEntry()
        expect(entry).toMatchObject({ step: 195, fullManaStep: 192 })
        expect(castTimingProblems(castOn(195, entry))).toEqual([expect.stringContaining("mana full since step 192")])
    })

    it("reports a bar filled outside gainMana and an effect after the cast entry", () => {
        let step = 0
        const creature = fakeCreature(false)
        const probe = installManaProbe(creature, () => step)
        step = 300
        creature.mana = creature.maxMana
        creature.startCastingAbility()
        const entry = probe.takeCastEntry()
        expect(entry?.fullManaStep).toBeNull()
        const problems = castTimingProblems(castOn(302, entry))
        expect(problems).toEqual([expect.stringContaining("cast started on step 300"), expect.stringContaining("mana full since step null")])
    })

    it("starts a new fill count after each cast", () => {
        let step = 0
        const creature = fakeCreature(true)
        const probe = installManaProbe(creature, () => step)
        step = 10
        creature.gainMana(100)
        expect(probe.takeCastEntry()?.fullManaStep).toBe(10)
        step = 40
        creature.gainMana(100)
        expect(probe.takeCastEntry()?.fullManaStep).toBe(40)
    })
})
