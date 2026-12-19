import { it, expect, vi } from "vitest"
import type { Game } from "../../src/game/scenes/Game"
import { ArenaAtmosphere } from "../../src/game/systems/Arena/ArenaAtmosphere"
import { classic } from "../../src/game/systems/Arena/ArenaPresets"
import { ArenaGeometry } from "../../src/game/systems/Arena/ArenaGeometry"
import { compose } from "../../src/game/systems/Arena/ArenaComposition"
import { resolveGraphicsProfile } from "../../src/game/systems/Graphics/GraphicsQuality"

it.each(["infernal-throne", "frozen-cathedral", "forgotten-forest", "necropolis", "celestial-temple", "abyssal-void", "dragons-lair"] as const)("limits animated layers and keeps architecture visible at rest: %s", (theme) => {
    class Sprite {
        visible = false
        active = false
        anims = { timeScale: 1 }
        destroy = vi.fn()
        play = vi.fn()
        setOrigin() {
            return this
        }
        setDisplaySize() {
            return this
        }
        setDepth() {
            return this
        }
        setVisible(v: boolean) {
            this.visible = v
            return this
        }
        setActive(v: boolean) {
            this.active = v
            return this
        }
    }
    const sprites: Sprite[] = []
    const scene = {
        anims: { exists: () => true },
        add: {
            sprite() {
                const s = new Sprite()
                sprites.push(s)
                return s
            },
        },
    } as unknown as Game
    const plan = compose(new ArenaGeometry(classic), { theme, seed: 8 })
    const fx = new ArenaAtmosphere(scene, plan)
    const counts = (["low", "normal", "high"] as const).map((p) => {
        fx.applyGraphicsProfile(resolveGraphicsProfile(p, { webgl: false }))
        expect(sprites.every((s, i) => plan.effects[i].frame === "dust" || s.visible)).toBe(true)
        return sprites.filter((s) => s.active).length
    })
    expect(counts[0]).toBe(0)
    expect(counts[1]).toBeGreaterThan(0)
    expect(counts[2]).toBeGreaterThan(counts[1])
    fx.dispose()
    fx.dispose()
    for (const s of sprites) expect(s.destroy).toHaveBeenCalledTimes(1)
})
