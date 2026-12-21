import { describe, expect, it, vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { __esModule: true },
            { get: (o, k) => (k === "default" ? runtime : k in o ? Reflect.get(o, k) : Reflect.get(runtime, k)), has: () => true },
        ),
)
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { CHARACTER_DISPLAY_NAMES, characterDisplayName, minionSourceName, renamedCharacter } from "../../src/game/creature/CharacterDisplayName"

// Saves, records, portraits and the Adventure network key characters by these names: they must never change.
const REGISTERED_KEYS = [
    "mordred", "maximus", "laherce", "megumin", "jadis", "lizwan", "zairon", "grok", "statikk", "helyna", "arthas",
    "vania", "banguela", "frank", "reno", "dracula", "rukia", "ymir", "chichi", "lalatina", "melo", "freud", "fandral",
    "rokmora", "ragnaros", "yue", "jacrost", "melisandre", "dranho", "robilton", "silvia", "clover", "saulo", "lucio",
    "nala", "antonio", "maricuri", "rodolfo", "sorita", "iago", "edno",
]

/** Franchise names the player must no longer see. */
const FORMER_NAMES = ["Megumin", "Lalatina", "Banguela", "Arthas", "Ragnaros", "Fandral", "Rukia", "Chichi", "Melisandre", "Jadis", "Statikk", "Guinsoo"]

describe("nome exibido dos personagens", () => {
    it("as chaves internas continuam as mesmas e todo nome novo pertence a um personagem registrado", () => {
        expect([...CharacterRegistry.getAllRegistered()].sort()).toEqual([...REGISTERED_KEYS].sort())
        for (const key of Object.keys(CHARACTER_DISPLAY_NAMES)) expect(CharacterRegistry.has(key)).toBe(true)
    })

    it("os renomeados mostram o nome novo e os demais a chave com inicial maiúscula", () => {
        for (const key of REGISTERED_KEYS) {
            const shown = characterDisplayName(key)
            if (renamedCharacter(key)) expect(shown).toBe(CHARACTER_DISPLAY_NAMES[key])
            else expect(shown).toBe(key[0].toUpperCase() + key.slice(1))
            expect(CharacterRegistry.definition(key).displayName).toBe(shown)
            expect(CharacterRegistry.definition(key).sheet(1).displayName).toBe(shown)
        }
        expect(characterDisplayName("megumin")).toBe("Megamin")
        expect(characterDisplayName("rokmora")).toBe("Rokmora")
        expect(renamedCharacter("skeleton")).toBeUndefined()
        expect(renamedCharacter("toString")).toBeUndefined()
    })

    it("nenhum nome exibido, habilidade ou descrição de habilidade cita um nome antigo", () => {
        for (const key of REGISTERED_KEYS) {
            const definition = CharacterRegistry.definition(key)
            const visible = [characterDisplayName(key), definition.profile.abilityName, definition.describe(1), definition.describe(3)].join("\n")
            for (const former of FORMER_NAMES) expect(visible, `${key} cita ${former}`).not.toContain(former)
        }
        expect(CharacterRegistry.definition("statikk").profile.abilityName).toBe("Gnu's Rage")
    })

    it("no Recount o minion de um personagem renomeado usa o nome novo e o de monstro fica igual", () => {
        expect(minionSourceName("chichi", "Attack")).toBe(`${CHARACTER_DISPLAY_NAMES.chichi}: Attack`)
        expect(minionSourceName("skeleton_archer", "Attack")).toBe("skeleton archer: Attack")
    })
})
