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
import { characterDetails } from "../../src/game/systems/Adventure/AdventureCharacterPresentation"
import { heroDisplayName } from "../../src/game/systems/Adventure/Lobby/AdventureHeroCatalog"
import type { Creature } from "../../src/game/creature/Creature"

/** The text the previous version built: the same sentence with the former names. */
const previousVersionText = (text: string) =>
    Object.entries(CHARACTER_DISPLAY_NAMES).reduce((t, [k, name]) => t.replaceAll(name, k[0].toUpperCase() + k.slice(1)), text.replace("Gnu's Rage", "Guinsoo's Rage"))

/** What the character sheet shows of the replicated ability: as received (previous version) or localized (this version). */
const sheetText = (version: "previous" | "current", details: { ability: string; description: string }) =>
    version === "previous" ? [details.ability, details.description] : [localizeCharacterText(details.ability), localizeCharacterText(details.description)]

// Saves, records, portraits and the Adventure network key characters by these names: they must never change.
const REGISTERED_KEYS = [
    "mordred", "maximus", "laherce", "megumin", "jadis", "lizwan", "zairon", "grok", "statikk", "helyna", "arthas",
    "vania", "banguela", "frank", "reno", "remulo", "dracula", "rukia", "ymir", "chichi", "lalatina", "melo", "freud", "fandral",
    "rokmora", "ragnaros", "yue", "jacrost", "melisandre", "dranho", "robilton", "silvia", "clover", "saulo", "lucio",
    "abel", "bolor", "nala", "antonio", "maricuri", "rodolfo", "sorita", "iago", "edno", "neryssa", "godric", "cassio", "silvano", "uriel", "luna", "kirido", "serginho", "filomena",
]

/** Franchise names the player must no longer see. */
const FORMER_NAMES = ["Megumin", "Lalatina", "Banguela", "Arthas", "Ragnaros", "Fandral", "Rukia", "Chichi", "Melisandre", "Jadis", "Statikk", "Guinsoo"]

describe("nome exibido dos personagens", () => {
    it.each([
        ["cassio", "Cássio"], ["bolor", "Bolor"], ["abel", "Abel"],
        ["kirido", "Kirido"], ["godric", "Godric"], ["maximus", "Maximus"],
    ])("exibe %s sem título na Torre e na Aventura", (key, name) => {
        const definition = CharacterRegistry.definition(key)
        expect(definition.name).toBe(key)
        expect(characterDisplayName(key)).toBe(name)
        expect(definition.displayName).toBe(name)
        expect(definition.sheet(1).displayName).toBe(name)
        expect(heroDisplayName(key)).toBe(name)
    })

    it("preserva títulos nas descrições de habilidades, inclusive no cooperativo", () => {
        const description = CharacterRegistry.definition("abel").describe(1)
        expect(description).toContain("[primary.main:Abel, o Flagelante]")
        expect(localizeCharacterText(description)).toBe(description)
        expect(localizeCharacterText("Bolor, o Decompositor")).toBe("Bolor, o Decompositor")
        const serginho = CharacterRegistry.definition("serginho").describe(1)
        expect(serginho).toContain("[primary.main:Serginho, o Monarca das Sombras]")
        expect(localizeCharacterText(serginho)).toBe(serginho)
        expect(localizeCharacterText("Serginho assimila a própria sombra.")).toBe("Serginho assimila a própria sombra.")
    })

    it("preserva as chaves dos jogáveis e os nomes das feras invocadas", () => {
        expect([...CharacterRegistry.getAllRegistered()].sort()).toEqual([...REGISTERED_KEYS].sort())
        const beasts = { pastor_bear: "Urso Guardião", pastor_wolf: "Lobo Predador", pastor_raven: "Corvo Agourento" }
        for (const [key, name] of Object.entries(beasts)) {
            expect(characterDisplayName(key)).toBe(name)
            expect(CharacterRegistry.has(key)).toBe(false)
        }
        for (const key of Object.keys(CHARACTER_DISPLAY_NAMES)) {
            expect(CharacterRegistry.has(key) || Object.prototype.hasOwnProperty.call(beasts, key), key).toBe(true)
        }
    })

    it("os renomeados mostram o nome novo e os demais a chave com inicial maiúscula", () => {
        for (const key of REGISTERED_KEYS) {
            const shown = characterDisplayName(key)
            expect(shown, key).not.toContain(",")
            if (renamedCharacter(key)) expect(shown).toBe(CHARACTER_DISPLAY_NAMES[key])
            else expect(shown).toBe(key[0].toUpperCase() + key.slice(1))
            expect(CharacterRegistry.definition(key).displayName).toBe(shown)
            expect(CharacterRegistry.definition(key).sheet(1).displayName).toBe(shown)
        }
        expect(characterDisplayName("megumin")).toBe("Megamin")
        expect(characterDisplayName("serginho")).toBe("Serginho")
        expect(characterDisplayName("rokmora")).toBe("Rokmora")
        expect(characterDisplayName("luna")).toBe("Luna")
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
            const former = current.map(previousVersionText)
            expect(former.map(localizeCharacterText), key).toEqual(current)
        }
        expect(localizeCharacterText("Lalatina protege os aliados; Ragnaros queima")).toBe("Lalatrina protege os aliados; Magmaros queima")
        expect(localizeCharacterText("Guinsoo's Rage")).toBe("Gnu's Rage")
        expect(localizeCharacterText("Rokmora e Arthasian")).toBe("Rokmora e Arthasian")
    })

    it("a ficha mostra a habilidade com os nomes da versão de quem a lê, nos dois sentidos da combinação de versões", () => {
        for (const key of REGISTERED_KEYS) {
            const definition = CharacterRegistry.definition(key)
            const current = [definition.profile.abilityName, definition.describe(1)]
            const unit = { name: key, abilityName: current[0], getAbilityDescription: () => current[1],
                abilitySheet: () => ({ evolution: 0 }), baseMaxMana: 1, speed: 1, calculateAttackRange: () => 1,
                ...(key === "remulo" ? { devouring: false, memory: { busy: false } } : {}),
            } as unknown as Creature
            // host on this version: details as this version replicates them
            const fromCurrentHost = characterDetails(unit)
            // host on the previous version: it sent its own text as is
            const fromPreviousHost = { ability: previousVersionText(current[0]), description: previousVersionText(current[1]) }
            expect(sheetText("previous", fromCurrentHost), `${key}: guest on the previous version, host on this one`).toEqual(current.map(previousVersionText))
            expect(sheetText("current", fromCurrentHost), `${key}: both on this version`).toEqual(current)
            expect(sheetText("current", fromPreviousHost), `${key}: guest on this version, host on the previous one`).toEqual(current)
        }
        const lalatina = CharacterRegistry.definition("lalatina")
        const details = characterDetails({ name: "lalatina", abilityName: lalatina.profile.abilityName, getAbilityDescription: () => lalatina.describe(1), baseMaxMana: 1, speed: 1, calculateAttackRange: () => 1 } as unknown as Creature)
        expect(details.description).toContain("Lalatina")
        expect(details.description).not.toContain("Lalatrina")
        expect(localizeCharacterText(details.description)).toContain("Lalatrina")
        const statik = characterDetails({ name: "statikk", abilityName: "Gnu's Rage", getAbilityDescription: () => "", baseMaxMana: 1, speed: 1, calculateAttackRange: () => 1 } as unknown as Creature)
        expect(statik.ability).toBe("Guinsoo's Rage")
        expect(localizeCharacterText(statik.ability)).toBe("Gnu's Rage")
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
