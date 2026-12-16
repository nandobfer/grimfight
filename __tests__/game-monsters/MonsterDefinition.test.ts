import { afterEach, describe, expect, it, vi } from "vitest"

// Real monster classes on the Phaser runtime stub, compared with their lightweight definitions.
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
import { scaleMonsterStats, scaledMonsterBaseScale } from "../../src/game/creature/CreatureProfile"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { computeCR } from "../../src/game/tools/ChallengeRating"
import { invalidateEncounterCRCache } from "../../src/game/tools/Encounter"
import { createCreatureScene } from "../support/creatureWorld"

void Game

const names = MonsterRegistry.names()

afterEach(() => vi.restoreAllMocks())

describe("monster definitions match fully built monsters", () => {
    it("exposes one definition per registered monster, keeping the normal flag", () => {
        expect(MonsterRegistry.definitions().map((definition) => definition.name)).toEqual(names)
        expect(MonsterRegistry.normalDefinitions().map((definition) => definition.name)).toEqual(MonsterRegistry.normalMonstersNames())
    })

    it.each(names)("%s: same challenge rating and base stats as the built monster", (name) => {
        const { scene } = createCreatureScene()
        const monster = MonsterRegistry.create(name, scene)
        const definition = MonsterRegistry.definition(name)

        expect(definition.challengeRating).toBe(monster.challengeRating)
        expect(definition.challengeRating).toBe(monster.calculateCR())
        expect(definition.profile.baseMaxHealth).toBe(monster.baseMaxHealth)
        expect(definition.profile.baseScale).toBe(monster.baseScale)
        expect(definition.profile.abilityName).toBe(monster.abilityName)
    })

    it.each(names)("%s: live scaling follows the shared scaling formulas", (name) => {
        const { scene } = createCreatureScene()
        const monster = MonsterRegistry.create(name, scene)
        const stats = MonsterRegistry.definition(name).stats()
        const mult = 1 + names.indexOf(name) / names.length

        monster.scaleStats(mult)
        monster.scaleSize(mult)
        scaleMonsterStats(stats, mult)

        expect(monster.baseMaxHealth).toBe(stats.baseMaxHealth)
        expect(monster.baseAttackDamage).toBe(stats.baseAttackDamage)
        expect(monster.challengeRating).toBe(computeCR(stats))
        expect(monster.baseScale).toBe(scaledMonsterBaseScale(stats.baseScale, mult))
    })

    it("answers repeated CR queries without building any monster, and refreshes after invalidation", () => {
        const build = vi.spyOn(Creature.prototype, "createAnimations")

        const first = MonsterRegistry.definitions().map((definition) => definition.challengeRating)
        const second = MonsterRegistry.definitions().map((definition) => definition.challengeRating)
        invalidateEncounterCRCache()
        const afterInvalidation = MonsterRegistry.definitions().map((definition) => definition.challengeRating)

        expect(second).toEqual(first)
        expect(afterInvalidation).toEqual(first)
        expect(build).not.toHaveBeenCalled()
    })

    it("a definition stats copy cannot change the registered profile", () => {
        const definition = MonsterRegistry.definitions()[0]
        const stats = definition.stats()
        scaleMonsterStats(stats, 3)

        expect(definition.stats().baseMaxHealth).toBe(definition.profile.baseMaxHealth)
        expect(stats.baseMaxHealth).not.toBe(definition.profile.baseMaxHealth)
    })
})
