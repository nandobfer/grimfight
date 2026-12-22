import { describe, expect, it } from "vitest"
import { monsterNames, towerMonsters } from "../../src/game/creature/monsters/MonsterRoster"
import { dungeons, exclusiveTheme, type DungeonTheme } from "../../src/game/systems/Adventure/Dungeon/DungeonThemeRegistry"
import { bossComposition } from "../../src/game/systems/Adventure/Expedition/AdventureBalance"
import { bossCatalog, bossEntry, legacyAttacks } from "../../src/game/systems/Adventure/Expedition/AdventureBossCatalog"
import { bossSpeciesNames } from "../../src/game/systems/Adventure/Expedition/AdventureBossNames"
import {
    bossPattern,
    bossPlan,
    bossPool,
    floorBossPlan,
    fullChance,
    legacyBossPlan,
    validBossPlan,
} from "../../src/game/systems/Adventure/Expedition/AdventureBossPlan"
import { royalStrikes } from "../../src/game/systems/Adventure/Expedition/AdventureBalance"
import { patterns } from "../../src/game/systems/Adventure/Expedition/SanctuaryAttacks"
import { AdventureLoot } from "../../src/game/systems/Adventure/Economy/AdventureLoot"

const themes = Object.keys(dungeons) as DungeonTheme[]
const config = (theme: DungeonTheme, floor: number, seed = 7) => ({ theme, size: "medium", seed, floor }) as const
const seeds = Array.from({ length: 120 }, (_, i) => i * 7919 + 3)

describe("catálogo", () => {
    it("registra todos os golpes com identidade, tema e papel, reaproveitando os valores de combate", () => {
        expect(bossCatalog).toHaveLength(themes.flatMap(theme => patterns[theme]).length)
        expect(new Set(bossCatalog.map((e) => e.id)).size).toBe(bossCatalog.length)
        for (const theme of themes) {
            const source = theme === "dark-dungeon" ? royalStrikes : patterns[theme]
            const entries = bossCatalog.filter((e) => e.theme === theme)
            expect(entries.map((e) => e.attack)).toEqual([...source])
            expect(entries.filter((e) => e.role === "basic")).toHaveLength(1)
            expect(legacyAttacks(theme).map((id) => bossEntry(id).attack)).toEqual([...source])
        }
        for (const e of bossCatalog) expect(e.shape).toBe(e.attack.shape)
    })
    it("declara o controle na própria habilidade", () => {
        const control = (name: string) => {
            const a = bossCatalog.find((e) => e.attack.name === name)!.attack
            return a.shape === "circles" ? a.control : undefined
        }
        expect(control("Prisão Cristalina")).toBe("freeze")
        expect(control("Emaranhado")).toBe("root")
        expect(control("Sepultura profana")).toBeUndefined()
    })
    it("nomeia toda espécie registrada", () => {
        expect(Object.keys(bossSpeciesNames).sort()).toEqual([...monsterNames].sort())
    })
})

describe("pool", () => {
    it.each(themes)("%s: família, chefe original e Torre, sem espécies exclusivas de outra masmorra", (theme) => {
        const pool = bossPool(theme)
        expect(new Set(pool).size).toBe(pool.length)
        for (const name of [...dungeons[theme].family, dungeons[theme].boss, ...towerMonsters]) expect(pool).toContain(name)
        for (const other of themes.filter((t) => t !== theme))
            for (const name of [...dungeons[other].family, dungeons[other].boss])
                if (!towerMonsters.includes(name) && !(dungeons[theme].family as readonly string[]).includes(name)) expect(pool).not.toContain(name)
        for (const name of pool) expect([undefined, theme], name).toContain(exclusiveTheme(name))
    })
    it.each(themes)("%s: toda espécie elegível é sorteável", (theme) => {
        const seen = new Set<string>()
        for (const seed of seeds) for (let floor = 1; floor <= 6; floor++) seen.add(bossPlan(config(theme, floor, seed)).monster)
        expect([...seen].sort()).toEqual([...bossPool(theme)].sort())
    })
})

describe("composição", () => {
    it("é determinística e independe da ordem de geração", () => {
        const a = bossPlan(config("frozen-cathedral", 12))
        for (let f = 1; f < 12; f++) bossPlan(config("frozen-cathedral", f))
        expect(bossPlan(config("frozen-cathedral", 12))).toEqual(a)
        expect(structuredClone(a)).toEqual(a)
    })
    it.each(themes)("%s: nunca repete a espécie em andares consecutivos", (theme) => {
        for (const seed of seeds.slice(0, 40)) {
            let previous = ""
            for (let floor = 1; floor <= 30; floor++) {
                const monster = bossPlan(config(theme, floor, seed)).monster
                expect(monster).not.toBe(previous)
                previous = monster
            }
        }
    })
    it("um save legado não repete a espécie fixa na descida seguinte", () => {
        for (const theme of themes)
            for (const seed of seeds.slice(0, 40)) {
                const legacy = legacyBossPlan(theme).monster
                const next = bossPlan(config(theme, 5, seed), legacy)
                expect(next.monster).not.toBe(legacy)
                expect(bossPlan(config(theme, 6, seed)).monster).not.toBe(next.monster)
            }
    })
    it("um básico, especiais de formas distintas sem repetição e progressão pelo andar", () => {
        const counts = new Map<number, Set<number>>()
        for (const theme of themes)
            for (const seed of seeds)
                for (const floor of [1, 2, 3, 4, 6, 9, 10, 40]) {
                    const plan = bossPlan(config(theme, floor, seed))
                    expect(validBossPlan(config(theme, floor, seed), plan)).toBe(true)
                    const entries = plan.attacks.map(bossEntry),
                        specials = entries.filter((e) => e.role === "special")
                    expect(entries.filter((e) => e.role === "basic")).toHaveLength(1)
                    expect(new Set(plan.attacks).size).toBe(plan.attacks.length)
                    expect(new Set(specials.map((e) => e.shape)).size).toBe(specials.length)
                    expect(plan.primaryAttack).toBe(specials[0].id)
                    expect(plan.title).toContain(bossEntry(plan.primaryAttack).epithet)
                    counts.set(floor, (counts.get(floor) ?? new Set()).add(specials.length))
                }
        for (const [floor, sizes] of counts) {
            const chance = fullChance(floor)
            if (chance <= 0) expect([...sizes]).toEqual([bossComposition.opening])
            else if (chance >= 1) expect([...sizes]).toEqual([bossComposition.full])
            else expect([...sizes].sort()).toEqual([bossComposition.opening, bossComposition.full])
        }
        for (let floor = 2; floor < 20; floor++) expect(fullChance(floor)).toBeGreaterThanOrEqual(fullChance(floor - 1))
    })
    it.each(themes)("%s: sorteia golpes de outros temas, com os locais mais frequentes", (theme) => {
        const local = new Map<string, number>(),
            foreign = new Map<string, number>()
        for (const seed of seeds) for (const floor of [1, 2, 3]) {
            for (const id of bossPlan(config(theme, floor, seed)).attacks) {
                const e = bossEntry(id)
                // Compare specials of the same shape, the only equivalent candidates.
                if (e.role !== "special" || e.shape !== "circles") continue
                const bucket = e.theme === theme ? local : foreign
                bucket.set(id, (bucket.get(id) ?? 0) + 1)
            }
        }
        expect(foreign.size).toBeGreaterThan(0)
        const mean = (m: Map<string, number>) => [...m.values()].reduce((a, b) => a + b, 0) / Math.max(1, m.size)
        expect(mean(local)).toBeGreaterThan(mean(foreign))
    })
    it("o padrão segue a ordem dos IDs e cada golpe mantém sua forma em qualquer posição", () => {
        const plan = bossPlan(config("forgotten-forest", 12))
        expect(bossPattern(plan)).toEqual(plan.attacks.map((id) => bossEntry(id).attack))
    })
    it("não consome os fluxos do loot, mercado ou planta", () => {
        const catalog = { components: () => ["bow", "rod"], completed: () => ["armor", "staff", "blade"], combinationResultFor: () => null }
        const c = config("dark-dungeon", 3)
        const loot = new AdventureLoot(c, catalog)
        const before = [loot.king(), loot.roll("common", "1:0")]
        bossPlan(c)
        expect([loot.king(), loot.roll("common", "1:0")]).toEqual(before)
    })
})

describe("validação e compatibilidade", () => {
    it("rejeita espécie, golpe, índice, nome e composição incompatíveis", () => {
        const c = config("dark-dungeon", 2)
        const plan = bossPlan(c)
        const broken = [
            { ...plan, monster: "ice_elemental" },
            { ...plan, attacks: [...plan.attacks, plan.attacks[0]] },
            { ...plan, attacks: plan.attacks.map((id, i) => (i ? id : "meteor")) },
            { ...plan, title: "Chefe" },
            { ...plan, primaryAttack: plan.attacks.find((id) => bossEntry(id).role === "basic")! },
            { ...plan, version: 2 },
            { ...legacyBossPlan("dark-dungeon"), monster: "slime" },
        ]
        for (const p of broken) expect(validBossPlan(c, p)).toBe(false)
        expect(validBossPlan(c, legacyBossPlan("dark-dungeon"))).toBe(true)
    })
    it("mantém o chefe fixo do andar salvo antes da GRI-226 e sorteia a partir da próxima descida", () => {
        const c = config("frozen-cathedral", 4)
        expect(floorBossPlan({ version: 2, config: c }, c)).toEqual(legacyBossPlan("frozen-cathedral"))
        expect(floorBossPlan({ version: 1, config: c }, c).legacy).toBe(true)
        const next = config("frozen-cathedral", 5)
        expect(floorBossPlan({ version: 2, config: c }, next)).toEqual(bossPlan(next))
        const saved = bossPlan(c)
        expect(floorBossPlan({ version: 3, config: c, boss: saved }, c)).toBe(saved)
        expect(() => floorBossPlan({ version: 3, config: c }, c)).toThrow()
        expect(floorBossPlan(undefined, c)).toEqual(bossPlan(c))
    })
})
