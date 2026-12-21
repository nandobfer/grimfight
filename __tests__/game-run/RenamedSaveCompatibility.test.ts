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
import { characterDisplayName } from "../../src/game/creature/CharacterDisplayName"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { AugmentsRegistry } from "../../src/game/systems/Augment/AugmentsRegistry"
import { TraitsRegistry } from "../../src/game/systems/Traits/TraitsRegistry"
import {
    defaultProgress,
    type RunCatalog,
    sanitizeCharacterDtos,
    sanitizeProgress,
    sanitizeStoreItems,
} from "../../src/game/systems/Run/RunSaveSchema"

// Same checks the Game scene makes on load: the real registries.
const catalog: RunCatalog = {
    hasItem: (key) => ItemRegistry.has(key),
    hasTrait: (name) => TraitsRegistry.names().includes(name),
    hasAugment: (name) => AugmentsRegistry.has(name),
    hasCharacter: (name) => CharacterRegistry.has(name),
}

const unit = (id: string, name: string, items: string[]) => ({
    id,
    name,
    level: 2,
    boardX: 480,
    boardY: 600,
    abilityDescription: "texto salvo antes da troca de nomes",
    baseCritDamageMultiplier: 1.5,
    items,
})

describe("saves gravados antes da troca de nomes", () => {
    it("carregam sem remover personagem nem item e mostram os nomes novos", () => {
        const board = [unit("a", "megumin", ["guinsoo", "titanichydra"]), unit("b", "statikk", ["redbuff"])]
        const bench = [unit("c", "chichi", ["morello"])]
        const store = [{ character: unit("d", "jadis", []), cost: 3, sold: false }]
        const progress = { ...defaultProgress(), floor: 9, playerGold: 14, playerLives: 3, availableItems: ["rabadon", "bluebuff", "ludenstempest"] }

        const loaded = {
            board: sanitizeCharacterDtos(board, catalog),
            bench: sanitizeCharacterDtos(bench, catalog),
            store: sanitizeStoreItems(store, catalog),
            progress: sanitizeProgress(progress, catalog),
        }
        for (const result of Object.values(loaded)) {
            expect(result.changed).toBe(false)
            expect(result.dropped).toEqual([])
        }
        expect(loaded.board.value).toEqual(board)
        expect(loaded.bench.value).toEqual(bench)
        expect(loaded.progress.value.availableItems).toEqual(progress.availableItems)

        expect([...loaded.board.value, ...loaded.bench.value, ...loaded.store.value.map((o) => o.character)].map((dto) => characterDisplayName(dto.name))).toEqual([
            "Megamin",
            "Statik",
            "Titi",
            "Jadia",
        ])
        expect(loaded.progress.value.availableItems?.map((key) => ItemRegistry.describe(key as string).name)).toEqual([
            "Archmage's Death Cap",
            "Azure Brand",
            "Echo Tempest",
        ])
    })
})
