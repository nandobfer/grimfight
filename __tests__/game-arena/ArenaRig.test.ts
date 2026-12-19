import { it, expect, vi } from "vitest"
import type { Game } from "../../src/game/scenes/Game"
import { ArenaRig } from "../../src/game/systems/Arena/ArenaRig"
import { compose } from "../../src/game/systems/Arena/ArenaComposition"
import { arenas, classic } from "../../src/game/systems/Arena/ArenaPresets"
import { GRAPHICS_PRESETS, resolveGraphicsProfile } from "../../src/game/systems/Graphics/GraphicsQuality"
import { ArenaGeometry } from "../../src/game/systems/Arena/ArenaGeometry"
import { initialAppearance, themes } from "../../src/game/systems/Arena/ArenaThemeRegistry"
import { FireEffect } from "../../src/game/fx/FireEffect"
vi.mock("../../src/game/fx/FireEffect", () => ({ FireEffect: vi.fn() }))
vi.mock("../../src/game/systems/Arena/ArenaRenderer", () => ({ renderArena: () => ({ destroy: vi.fn() }) }))
it("creates only atmospheric sprites across swaps, profile switches and restarts", () => {
    const extra = vi.fn()
    const live = new Set<{ timeScale?: number }>()
    const scene = {
        textures: { remove: vi.fn(), get: () => atlas },
        anims: { exists: () => true },
        lights: { addLight: extra },
        time: { addEvent: extra },
        tweens: { add: extra },
        add: {
            sprite: (_x: number, _y: number, key: string) => {
                expect(themes.some((t) => t.id === key)).toBe(true)
                const anims = {}
                live.add(anims)
                return {
                    anims,
                    setOrigin: vi.fn().mockReturnThis(),
                    setDisplaySize: vi.fn().mockReturnThis(),
                    setDepth: vi.fn().mockReturnThis(),
                    setVisible: vi.fn().mockReturnThis(),
                    setActive: vi.fn(),
                    play: vi.fn(),
                    destroy: () => live.delete(anims),
                }
            },
        },
    } as unknown as Game
    for (const def of [...arenas, classic]) {
        const rig = new ArenaRig(scene, new ArenaGeometry(def))
        for (const { id: theme } of themes)
            for (const seed of [42, 73]) {
                rig.apply({ theme, seed })
                expect(live.size).toBe(compose(new ArenaGeometry(def), { theme, seed }).effects.length)
                for (const preset of GRAPHICS_PRESETS) {
                    const profile = resolveGraphicsProfile(preset, { webgl: true })
                    rig.applyGraphicsProfile(profile)
                    for (const anims of live) expect(anims.timeScale).toBe(profile.arena.speed)
                }
            }
        rig.dispose()
        expect(live.size).toBe(0)
        expect(extra).not.toHaveBeenCalled()
        expect(FireEffect).not.toHaveBeenCalled()
    }
})
it("retains the last room on failure, frees textures on swap and dispose", () => {
    const remove = vi.fn(),
        sprite = vi.fn()
    const rig = new ArenaRig(
        { textures: { remove, get: () => atlas }, anims: { exists: () => true }, add: { sprite } } as unknown as Game,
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
    expect(() => rig.apply({ theme: "frozen-cathedral", seed: 23 })).toThrow("failed")
    expect(first.destroy).not.toHaveBeenCalled()
    expect(remove).toHaveBeenCalledTimes(1)
    const last = rig.apply({ theme: "frozen-cathedral", seed: 8 })
    expect(rig.apply({ theme: "frozen-cathedral", seed: 8 })).toBe(last)
    expect(first.destroy).toHaveBeenCalledTimes(1)
    rig.dispose()
    rig.dispose()
    expect(remove).toHaveBeenCalledTimes(3)
    expect(last.destroy).toHaveBeenCalledTimes(1)
})
const atlas = {
    has: () => true,
    get: (frame: string) => {
        const size = frame.startsWith("chest") ? 148 : 192
        return { cutWidth: size, cutHeight: size }
    },
}

it("rejects a mismatched interactive frame before binding the new controllers", () => {
    const bind = vi.fn()
    const invalid = {
        ...atlas,
        get: (frame: string) => (frame === "chest-active1" ? { cutWidth: 0, cutHeight: 148 } : atlas.get(frame)),
    }
    const rig = new ArenaRig({ textures: { get: () => invalid } } as unknown as Game, new ArenaGeometry(classic))
    expect(() => rig.apply(initialAppearance, bind)).toThrow("chest-active1")
    expect(() => rig.apply({theme:"necropolis",seed:73}, bind)).toThrow("chest-active1")
    expect(bind).not.toHaveBeenCalled()
})
