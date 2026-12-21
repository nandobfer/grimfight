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
import { readFileSync } from "node:fs"
import { CHARACTER_DISPLAY_NAMES, characterDisplayName, localizeCharacterText, minionSourceName, renamedCharacter } from "../../src/game/creature/CharacterDisplayName"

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

    it("na Aventura, o texto replicado por um anfitrião de versão anterior aparece com os nomes desta versão", () => {
        for (const key of REGISTERED_KEYS) {
            const definition = CharacterRegistry.definition(key)
            const current = [definition.profile.abilityName, definition.describe(1)]
            // a host on this version sends the current text: shown unchanged
            for (const text of current) expect(localizeCharacterText(text)).toBe(text)
            // a host on the previous version sends the former names
            const former = current.map((text) =>
                Object.entries(CHARACTER_DISPLAY_NAMES).reduce((t, [k, name]) => t.replaceAll(name, k[0].toUpperCase() + k.slice(1)), text.replace("Gnu's Rage", "Guinsoo's Rage")),
            )
            expect(former.map(localizeCharacterText), key).toEqual(current)
        }
        expect(localizeCharacterText("Lalatina protege os aliados; Ragnaros queima")).toBe("Lalatrina protege os aliados; Magmaros queima")
        expect(localizeCharacterText("Guinsoo's Rage")).toBe("Gnu's Rage")
        expect(localizeCharacterText("Rokmora e Arthasian")).toBe("Rokmora e Arthasian")
    })

    it("a votação da expedição replica chaves e cada cliente resolve o nome exibido", () => {
        const runtime = readFileSync("src/game/systems/Adventure/Expedition/ExpeditionRuntime.ts", "utf8")
        expect(runtime).toMatch(/names: f\.vote\?\.all\.map\(.*\)!\.pilot\),/)
        expect(runtime).not.toMatch(/names:.*characterDisplayName/)
        expect(readFileSync("src/game/ui/Adventure/AdventureHud.ts", "utf8")).toContain("e.names?.map(characterDisplayName)")
        const sheet = readFileSync("src/game/ui/Adventure/AdventureCharacterSheet.ts", "utf8")
        expect(sheet).toContain("localizeCharacterText(d.ability)")
        expect(sheet).toContain("localizeCharacterText(d.description)")
    })

    it("no Recount o minion de um personagem renomeado usa o nome novo e o de monstro fica igual", () => {
        expect(minionSourceName("chichi", "Attack")).toBe(`${CHARACTER_DISPLAY_NAMES.chichi}: Attack`)
        expect(minionSourceName("skeleton_archer", "Attack")).toBe("skeleton archer: Attack")
    })
})
