import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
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
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"

/** Item keys whose shown name changed; the key, its texture and every recipe stay the same. */
const RENAMED_ITEMS: Record<string, string> = {
    guinsoo: "Gnu's Rage Blade",
    rabadon: "Archmage's Death Cap",
    warmog: "Warlord's Armor",
    nashor: "Wyrm's Tooth",
    morello: "Necronomicon",
    sterak: "Last Stand Gauntlet",
    shojin: "Spirit Spear",
    hextechgunblade: "Arcane Gunblade",
    redbuff: "Crimson Brand",
    bluebuff: "Azure Brand",
    ludenstempest: "Echo Tempest",
    trinityforce: "Trinity's Might",
    manazane: "Manaspire",
    titanichydra: "Colossal Hydra",
}

const FORMER_NAMES = [
    "Guinsoo", "Rabadon", "Warmog", "Nashor", "Morello", "Sterak", "Shojin", "Hextech", "Red Buff", "Blue Buff", "Luden",
    "Trinity's Force", "Trinity Force", "Manazane", "Titanic", "Megumin", "Lalatina", "Ragnaros", "Arthas", "Statikk",
]

const sources = (dir: string): string[] =>
    readdirSync(dir).flatMap((entry) => {
        const path = join(dir, entry)
        return statSync(path).isDirectory() ? sources(path) : path.endsWith(".ts") ? [path] : []
    })

describe("nomes exibidos dos itens", () => {
    it("as chaves renomeadas continuam registradas e mostram o nome novo", () => {
        for (const [key, name] of Object.entries(RENAMED_ITEMS)) {
            expect(ItemRegistry.has(key)).toBe(true)
            expect(ItemRegistry.describe(key).name).toBe(name)
        }
    })

    it("nenhum nome ou descrição de item cita um nome antigo", () => {
        for (const key of ItemRegistry.entries()) {
            const { name, descriptionLines } = ItemRegistry.describe(key)
            const visible = [name, ...descriptionLines].join("\n")
            for (const former of FORMER_NAMES) expect(visible, `${key} cita ${former}`).not.toContain(former)
        }
    })

    it("textos de augments e traits não citam nomes antigos", () => {
        const files = [...sources("src/game/systems/Augment"), ...sources("src/game/systems/Traits")]
        expect(files.length).toBeGreaterThan(0)
        for (const file of files) {
            const text = readFileSync(file, "utf8")
            for (const former of FORMER_NAMES) expect(text, `${file} cita ${former}`).not.toContain(former)
        }
    })

    it("as receitas com itens renomeados produzem as mesmas chaves", () => {
        for (const key of Object.keys(RENAMED_ITEMS).filter((k) => ItemRegistry.completed().includes(k))) {
            const pair = ItemRegistry.components().flatMap((a) => ItemRegistry.components().map((b) => [a, b] as const)).find(([a, b]) => ItemRegistry.combinationResultFor(a, b) === key)
            expect(pair, `receita de ${key}`).toBeDefined()
            expect(ItemRegistry.combinationResultFor(pair![1], pair![0])).toBe(key)
        }
    })
})
