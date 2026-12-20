import { it, expect, vi } from "vitest"
import { DungeonLighting } from "../../src/game/systems/Adventure/Dungeon/DungeonLighting"
import { DungeonLayout, world } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import { DungeonGeometry } from "../../src/game/systems/Adventure/Dungeon/DungeonGeometry"
import { DungeonVisibility } from "../../src/game/systems/Adventure/Dungeon/DungeonVisibility"
import { fireballLight } from "../../src/game/fx/FireLights"
import { LightBudget } from "../../src/game/systems/Graphics/LightBudget"

it("reserva espaço para uma reanimação sem revogar o outro herói", () => {
    const remove = vi.fn(), revoked = vi.fn()
    const budget = new LightBudget({add: () => ({}), remove}, 2)
    const hero = budget.acquire(0, 0, 1, 1, 1)!
    const fx = budget.acquire(0, 0, 1, 1, 1, revoked)!
    budget.reserve(1, new Set([hero]))
    expect(remove).toHaveBeenCalledWith(fx)
    expect(revoked).toHaveBeenCalledOnce()
    expect(budget.owns(hero)).toBe(true)
    expect(budget.acquire(0, 0, 1, 1, 1)).toBeDefined()
})
vi.mock("phaser", () => ({ default: { Renderer: { WebGL: { WebGLRenderer: class {}, Pipelines: { LightPipeline: class {} } } } } }))
vi.mock("../../src/game/systems/Adventure/Dungeon/DungeonLightPipeline", () => ({
    DungeonLightPipeline: class {
        manager = { remove: vi.fn() }
        destroy() {}
    },
}))
vi.mock("../../src/game/systems/Adventure/Dungeon/DungeonShadowAtlas", () => ({
    DungeonShadowAtlas: class {
        step = 2
        sync() {}
        dispose() {}
    },
}))
import Phaser from "phaser"
it.each([true, false])("acompanha e libera cada luz sem duplicação, WebGL=%s", (webgl) => {
    const map = new DungeonLayout(12, 6, 1)
    map.carve(1, 1, 10, 3)
    const v = new DungeonVisibility(new DungeonGeometry(map))
    const a = world({ x: 3, y: 2 }),
        b = world({ x: 4, y: 2 })
    const gl = { getParameter: () => 4096 },
        renderer = webgl
            ? Object.assign(Object.create(Phaser.Renderer.WebGL.WebGLRenderer.prototype), { gl, pipelines: { add: vi.fn() } })
            : {}
    const lights = { setAmbientColor: vi.fn(), maxLights: 2, addLight: vi.fn(() => ({ setPosition: vi.fn() })), removeLight: vi.fn() }
    const scene = { game: { renderer }, lights, children: { list: [] }, combatClock: { nowMs: 0 }, camera: { id: 1 } }
    const l = new DungeonLighting(scene as unknown as ConstructorParameters<typeof DungeonLighting>[0], v)
    v.update(a, [a, b])
    l.sync()
    a.x += 2
    v.update(a, [a, b])
    l.sync()
    expect(lights.addLight).toHaveBeenCalledTimes(webgl ? 2 : 0)
    if (webgl) expect(l.light?.setPosition).toHaveBeenLastCalledWith(a.x, a.y)
    const fx = { ...a, active: true, scene, visible: true, alpha: 1, scaleX: 1, scaleY: 1 }
    l.emitLight(fx as unknown as Phaser.GameObjects.Sprite, fireballLight)
    l.sync()
    expect(lights.removeLight).not.toHaveBeenCalled()
    v.update(a, [a])
    l.sync()
    expect(lights.addLight).toHaveBeenCalledTimes(webgl ? 3 : 0)
    fx.x += 1000
    l.sync()
    expect(fx).toHaveProperty("cameraFilter", 1)
    v.update(a, [a, b])
    l.sync()
    l.dispose()
    l.dispose()
    expect(lights.removeLight).toHaveBeenCalledTimes(webgl ? 4 : 0)
})
