import { it, expect, vi } from "vitest"
import type { Game } from "../../src/game/scenes/Game"
import { ArenaRig } from "../../src/game/systems/Arena/ArenaRig"
import { classic } from "../../src/game/systems/Arena/ArenaPresets"
import { ArenaGeometry } from "../../src/game/systems/Arena/ArenaGeometry"
import { initialAppearance } from "../../src/game/systems/Arena/ArenaThemeRegistry"
vi.mock("../../src/game/fx/FireEffect", () => ({
    FireEffect: class {
        setDepth() {
            return this
        }
        destroy() {}
    },
}))
vi.mock("../../src/game/systems/Arena/ArenaRenderer", () => ({ renderArena: () => ({ destroy: vi.fn() }) }))
it("retains the last room on failure, frees textures on swap and dispose", () => {
    const remove = vi.fn(),
        sprite = vi.fn()
    const rig = new ArenaRig(
        { textures: { remove, get: () => ({ has: () => true }) }, anims: { exists: () => true }, add: { sprite } } as unknown as Game,
        new ArenaGeometry(classic),
    )
    sprite.mockImplementation(() => ({
        setOrigin() {
            return this
        },
        setDisplaySize() {
            return this
        },
        setDepth() {
            return this
        },
        play() {},
        destroy() {},
    }))
    const first = rig.apply(initialAppearance),
        count = sprite.mock.calls.length
    expect(rig.apply(initialAppearance)).toBe(first)
    expect(sprite).toHaveBeenCalledTimes(count)
    sprite.mockImplementationOnce(() => {
        throw Error("failed")
    })
    expect(() => rig.apply({ theme: 'frozen-cathedral', seed: 23 })).toThrow("failed")
    expect(first.destroy).not.toHaveBeenCalled()
    expect(remove).toHaveBeenCalledTimes(1)
    const last = rig.apply({ theme: 'frozen-cathedral', seed: 8 })
    expect(rig.apply({ theme: 'frozen-cathedral', seed: 8 })).toBe(last)
    expect(first.destroy).toHaveBeenCalledTimes(1)
    rig.dispose()
    rig.dispose()
    expect(remove).toHaveBeenCalledTimes(3)
    expect(last.destroy).toHaveBeenCalledTimes(1)
})
