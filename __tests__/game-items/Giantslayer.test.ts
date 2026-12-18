import { describe, expect, it, vi } from "vitest"

vi.mock("phaser", async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return new Proxy({ __esModule: true }, {
        get: (target, key) => (key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key]),
        has: () => true,
    })
})

import { Game } from "../../src/game/scenes/Game"
import { Archer } from "../../src/game/creature/classes/Archer"
import { PlayerTeam } from "../../src/game/creature/character/PlayerTeam"
import { ArtifactAndCompletedAnvilAugment } from "../../src/game/systems/Augment/ArtifactAndCompletedAnvilAugment"
import { RNG } from "../../src/game/tools/RNG"
import { Item } from "../../src/game/systems/Items/Item"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { createCombatArena } from "../support/combatArena"

void Game

describe("Giantslayer and the completed item catalog", () => {
    it("maps every unordered component pair to a different completed item", () => {
        const components = ItemRegistry.components()
        const results = components.flatMap((first, index) =>
            components.slice(index).map((second) => {
                const result = ItemRegistry.combinationResultFor(first, second)
                expect(result).toBeTruthy()
                expect(ItemRegistry.combinationResultFor(second, first)).toBe(result)
                return result
            })
        )
        expect(results).toHaveLength(36)
        expect(new Set(results).size).toBe(36)
        expect(results.sort()).toEqual(ItemRegistry.completed().sort())
    })

    it.each([
        ["cloak", "giantslayer"],
        ["vest", "titanresolve"],
        ["sword", "krakenslayer"],
    ])("previews and crafts bow + %s in both orders", (key, expected) => {
        const { scene } = createCombatArena({ state: "idle" })
        const bow = ItemRegistry.create("bow", scene)
        const other = ItemRegistry.create(key, scene)
        const pairs: [Item, Item][] = [[bow, other], [other, bow]]
        for (const pair of pairs) {
            const preview = Item.getMergeResult(pair)
            expect(preview?.key).toBe(expected)
            expect(ItemRegistry.merge(scene, pair)).toMatchObject(ItemRegistry.describe(expected))
        }
    })

    it("offers Giantslayer as a completed item and honors exclusions", () => {
        const { scene } = createCombatArena()
        const others = ItemRegistry.completed().filter((key) => key !== "giantslayer")
        expect(ItemRegistry.randomCompleted(scene, others, true)).toMatchObject({
            key: "giantslayer",
            name: "Giantslayer",
            descriptionLines: ["+5 ARM", "+10% AS", "Passive: Penetrates 30% of the target's armor."],
        })
        const pick = vi.spyOn(RNG, "pick")
        try {
            ItemRegistry.randomCompleted(scene, ["giantslayer"], true)
            expect(pick.mock.calls[0][0]).toEqual(others)
            pick.mockImplementation((pool) => pool.find((key) => key === "giantslayer") ?? pool[0])
            const offer = ArtifactAndCompletedAnvilAugment.rollOffer(scene)
            expect(offer.filter((item) => item.key === "giantslayer")).toHaveLength(1)
        } finally {
            pick.mockRestore()
        }
    })

    it("restores the bag and equipment from a batched save alongside a legacy Titan's Resolve", () => {
        const storage = new Map<string, string>()
        const setup = () => {
            const arena = createCombatArena({ state: "idle" })
            Object.assign(arena.playerTeam, { saveCurrentCharacters: PlayerTeam.prototype.saveCurrentCharacters, emitAugments: vi.fn() })
            return arena
        }
        vi.stubGlobal("localStorage", {
            getItem: (key: string) => storage.get(key) ?? null,
            setItem: (key: string, value: string) => storage.set(key, value),
            removeItem: (key: string) => storage.delete(key),
        })
        try {
            const arena = setup()
            const { scene } = arena
            const unit = arena.addPlayer(new Archer(scene, "archer-save"))
            const legacy = { ...unit.getDto(), items: ["titanresolve"] }
            storage.set("characters", JSON.stringify([legacy]))
            scene.runPersistence.hydrate(() => unit.loadFromDto(scene.getSavedCharacters()[0]))
            expect(unit.getDto().items).toEqual(["titanresolve"])
            scene.runPersistence.batch(() => {
                const item = ItemRegistry.create("giantslayer", scene)
                scene.inventory.add(item)
                unit.requestEquip(item)
                // The pending progress write must see this second copy added before the batch closes.
                scene.inventory.add(ItemRegistry.create("giantslayer", scene))
                expect(scene.getSavedCharacters()[0].items).toEqual(["titanresolve"])
                expect(storage.has("progress")).toBe(false)
            })

            const fresh = setup()
            const restored = fresh.addPlayer(new Archer(fresh.scene, legacy.id))
            fresh.scene.runPersistence.hydrate(() => {
                fresh.scene.loadProgress()
                restored.loadFromDto(fresh.scene.getSavedCharacters()[0])
            })
            expect(fresh.scene.inventory.serialize()).toEqual(["giantslayer"])
            expect(restored.getDto().items).toEqual(["titanresolve", "giantslayer"])
            restored.refreshStats()
            const ad = restored.attackDamage
            restored.emit("damage-taken", 1, unit)
            expect(restored.attackDamage).toBeGreaterThan(ad)
            expect(restored.armorPenetration).toBe(0.3)
        } finally {
            vi.unstubAllGlobals()
        }
    })
})
