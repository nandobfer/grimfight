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
import { characterPortraitPath } from "../../src/game/creature/visual/CreatureRigCatalog"
import { pilots } from "../../src/game/systems/Adventure/AdventureTypes"
import { specialists } from "../../src/game/systems/Adventure/Heroes/AdventureA10"
import { memberships } from "../../src/game/systems/Adventure/Party/AdventureTraits"
import {
    filterHeroes,
    heroDisplayName,
    heroEntries,
    noFilter,
    normalize,
    orderHeroes,
    traitOptions,
} from "../../src/game/systems/Adventure/Lobby/AdventureHeroCatalog"

const entries = heroEntries({ pilots, profile: (hero) => CharacterRegistry.definition(hero).profile, memberships })

describe("catálogo de heróis do lobby", () => {
    it("cada piloto tem nome, estilo, habilidade e retrato", () => {
        expect(entries.map((e) => e.id)).toEqual(pilots)
        for (const e of entries) {
            expect(e.name).toBe(heroDisplayName(e.id))
            expect(e.name[0]).toBe(e.name[0].toUpperCase())
            expect(e.styleLabel).toMatch(/^(Corpo a corpo|À distância) · \S/)
            expect(e.abilityName).toBe(CharacterRegistry.definition(e.id).profile.abilityName)
            expect(characterPortraitPath(e.id)).toBeTruthy()
        }
    })
    it("mostra o nome exibido do herói, não a chave interna", () => {
        expect(heroDisplayName("megumin")).toBe("Megamin")
        expect(entries.find((e) => e.id === "chichi")?.name).toBe("Titi")
        expect(heroDisplayName("maximus")).toBe("Maximus")
    })
    it("o alcance segue o perfil registrado de cada classe", () => {
        for (const e of entries) expect(e.range === "melee").toBe(CharacterRegistry.definition(e.id).profile.baseAttackRange <= 1)
        expect(entries.some((e) => e.range === "melee")).toBe(true)
        expect(entries.some((e) => e.range === "ranged")).toBe(true)
    })
    it("os traits vêm das composições registradas", () => {
        for (const e of entries) expect(e.traits).toEqual(memberships.filter((t) => t.comp.includes(e.id)).map((t) => t.name))
        expect(traitOptions(entries)).toEqual([...new Set(memberships.filter((t) => t.comp.some((n) => pilots.includes(n as never))).map((t) => t.name))].sort((a, b) => a.localeCompare(b)))
    })
    it("filtra por estilo, especialistas, trait e busca com ou sem acento", () => {
        expect(filterHeroes(entries, noFilter)).toEqual(entries)
        const melee = filterHeroes(entries, { ...noFilter, style: "melee" })
        const ranged = filterHeroes(entries, { ...noFilter, style: "ranged" })
        expect(melee.length + ranged.length).toBe(entries.length)
        expect(melee.every((e) => e.range === "melee")).toBe(true)
        expect(filterHeroes(entries, { ...noFilter, style: "specialist" }).map((e) => e.id)).toEqual(specialists)
        const trait = memberships[0].name
        expect(filterHeroes(entries, { ...noFilter, trait }).every((e) => e.traits.includes(trait))).toBe(true)
        expect(filterHeroes(entries, { ...noFilter, query: "MEGAMIN" }).map((e) => e.id)).toEqual(["megumin"])
        expect(filterHeroes(entries, { ...noFilter, query: "megumin" })).toEqual([])
        const accented = entries.find((e) => normalize(e.abilityName) !== e.abilityName.toLowerCase().trim())
        if (accented) {
            const plain = normalize(accented.abilityName)
            expect(filterHeroes(entries, { ...noFilter, query: plain })).toContainEqual(accented)
            expect(filterHeroes(entries, { ...noFilter, query: accented.abilityName.toUpperCase() })).toContainEqual(accented)
        }
        expect(filterHeroes(entries, { ...noFilter, query: "à distância" })).toEqual(ranged)
        expect(filterHeroes(entries, { ...noFilter, query: "zzzz" })).toEqual([])
    })
    it("disponíveis vêm antes dos reservados, mantendo a ordem dentro de cada grupo", () => {
        const reserved: Record<string, number> = { maximus: 1, megumin: 3 }
        const ordered = orderHeroes(entries, (hero) => reserved[hero])
        expect(ordered).toHaveLength(entries.length)
        expect(ordered.slice(-2).map((e) => e.id)).toEqual(["maximus", "megumin"])
        expect(ordered.slice(0, -2)).toEqual(entries.filter((e) => !(e.id in reserved)))
    })
})
