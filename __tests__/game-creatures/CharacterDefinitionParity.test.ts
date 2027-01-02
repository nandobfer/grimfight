import { afterEach, describe, expect, it, vi } from "vitest"

// Real character classes run on the Phaser runtime stub, so the lightweight definitions can be
// compared with what a fully built unit reports.
const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return { runtime }
})

vi.mock("phaser", () => {
    const runtime = phaser.runtime
    return new Proxy(
        { __esModule: true },
        {
            get: (target, key) => (key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key]),
            has: () => true,
        }
    )
})

import { Game } from "../../src/game/scenes/Game"
import { Creature } from "../../src/game/creature/Creature"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { applyCharacterLevel, resolveCreatureProfile } from "../../src/game/creature/CreatureProfile"
import { createCreatureScene } from "../support/creatureWorld"

void Game

const levels = [1, 2, 3]
const names = CharacterRegistry.getAllRegistered()

function buildUnit(name: string, level: number) {
    const { scene } = createCreatureScene()
    const character = CharacterRegistry.create(name, scene, "offer-id")
    character.levelUpTo(level)
    // The store used to build offers like this: level ups reset the stats, level 1 computes them.
    if (character.level === 1) character.calculateStats()
    return character
}

afterEach(() => vi.restoreAllMocks())

describe("character definitions match fully built units", () => {
    it("covers every registered character", () => {
        expect(names.length).toBeGreaterThan(0)
        for (const name of names) expect(CharacterRegistry.definition(name).name).toBe(name)
    })

    it.each([5,6])("reports Serginho's live probabilities for %i rolls independently of the shop", n=>{
        const m=buildUnit('serginho',1)
        m.destinyRolls=n
        expect(m.getAbilityDescription()).toContain(n===5?'92,22%':'95,33%')
        expect(CharacterRegistry.definition('serginho').describe(1)).toContain('40,00%')
    })
    it("reports Kirido's current Destiny attempts without changing his store offer", () => {
        const unit = buildUnit("kirido", 1)
        const offer = CharacterRegistry.definition("kirido").offerDto("offer-id", 1)
        const attempts = unit.destinyRolls + 1
        unit.destinyRolls = attempts

        expect(unit.getAbilityDescription()).toContain(`Tentativas por etapa: ${attempts}.`)
        expect(offer.abilityDescription).not.toBe(unit.getAbilityDescription())
    })

    it.each(names.flatMap((name) => levels.map((level) => [name, level] as const)))("%s at level %i: same offer DTO", (name, level) => {
        const unit = buildUnit(name, level)

        expect(CharacterRegistry.definition(name).offerDto("offer-id", level)).toEqual(unit.getDto())
    })

    it.each(names)("%s: the sheet carries the same stats as the built unit", (name) => {
        for (const level of levels) {
            const unit = buildUnit(name, level)
            const sheet = CharacterRegistry.definition(name).sheet(level)

            expect(sheet.maxHealth).toBe(unit.maxHealth)
            expect(sheet.attackDamage).toBe(unit.attackDamage)
            expect(sheet.abilityPower).toBe(unit.abilityPower)
            expect(sheet.attackSpeed).toBe(unit.attackSpeed)
            expect(sheet.armor).toBe(unit.armor)
            expect(sheet.maxMana).toBe(unit.maxMana)
            expect(sheet.abilityName).toBe(unit.abilityName)
        }
    })

    it.each(names)("%s: the built unit starts from the resolved static profile", (name) => {
        const unit = buildUnit(name, 1)
        const definition = CharacterRegistry.definition(name)

        expect(resolveCreatureProfile(definition.ctor).baseMaxHealth).toBe(unit.baseMaxHealth)
        expect(definition.profile.baseAttackSpeed).toBe(unit.baseAttackSpeed)
        expect(definition.profile.baseCritDamageMultiplier).toBe(unit.baseCritDamageMultiplier)
    })

    it("levels a live character with the same step the definition uses", () => {
        const name = names[0]
        const unit = buildUnit(name, 4)
        const expected = { ...CharacterRegistry.definition(name).profile }
        applyCharacterLevel(expected, 4)

        expect(unit.baseMaxHealth).toBe(expected.baseMaxHealth)
        expect(unit.baseAttackDamage).toBe(expected.baseAttackDamage)
        expect(unit.baseAbilityPower).toBe(expected.baseAbilityPower)
    })

    it("answers repeated queries without building any combatant", () => {
        const build = vi.spyOn(Creature.prototype, "createAnimations")

        const first = names.flatMap((name) => levels.map((level) => CharacterRegistry.definition(name).offerDto(`${name}-${level}`, level)))
        const second = names.flatMap((name) => levels.map((level) => CharacterRegistry.definition(name).offerDto(`${name}-${level}`, level)))

        expect(second).toEqual(first)
        expect(build).not.toHaveBeenCalled()
    })
})
