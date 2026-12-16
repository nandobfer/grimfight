import { describe, expect, it, vi } from "vitest"

// A real creature (its real HUD and ProgressBars) and the real InventoryBag panel, under the
// permissive Phaser runtime stub. The depths compared are the ones each object received.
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
import { Archer } from "../../src/game/creature/classes/Archer"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { InventoryBag } from "../../src/game/ui/InventoryBag"
import { permissive } from "../support/phaserRuntimeStub"
import { createCombatArena } from "../support/combatArena"
import { blocker, createInventoryDouble, createSceneDouble, fakeItem, panelContainer } from "../game-items/inventoryBagDoubles"

void Game

type DrawnGraphic = { depth: number }

/** Records every Graphics the scene creates and the depth it was given. */
function recordGraphics(scene: Game) {
    const drawn: DrawnGraphic[] = []
    const add = (scene as unknown as { add: Record<string, unknown> }).add
    Object.assign(scene, {
        add: permissive({
            ...add,
            graphics: () => {
                const graphic = permissive({
                    depth: 0,
                    setDepth(depth: number) {
                        graphic.depth = depth
                        return graphic
                    },
                })
                drawn.push(graphic)
                return graphic
            },
        }),
    })
    return drawn
}

function openPanelFloor() {
    const { scene, created } = createSceneDouble()
    const bag = new InventoryBag(scene, createInventoryDouble([fakeItem("component", 0)]))
    bag.open()
    const layers = [blocker(created), panelContainer(created)]
    expect(layers.every((layer) => layer.visible)).toBe(true)
    const floor = Math.min(...layers.map((layer) => layer.depth))
    bag.dispose()
    return floor
}

describe("creature bars stay below the open backpack panel", () => {
    it.each([
        ["character", (scene: Game) => new Archer(scene, "depth-archer")],
        ["monster", (scene: Game) => new Skeleton(scene)],
    ])("%s: background, fill and shield layers of both bars are drawn under the panel", (_kind, build) => {
        const arena = createCombatArena()
        const drawn = recordGraphics(arena.scene)

        build(arena.scene)
        // bars: background, fill and shield graphics for health and for the resource
        const barLayers = drawn.slice(0, 6)
        expect(barLayers).toHaveLength(6)

        const panelFloor = openPanelFloor()
        expect(Number.isFinite(panelFloor)).toBe(true)
        for (const layer of barLayers) {
            expect(Number.isFinite(layer.depth)).toBe(true)
            expect(layer.depth).toBeLessThan(panelFloor)
        }
    })
})
