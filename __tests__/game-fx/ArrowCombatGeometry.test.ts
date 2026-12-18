import { expect, it, vi } from "vitest"
import { configureArrow } from "../../src/game/fx/ArrowCombatGeometry"

it.each([
    ["basic", 0.2, -8],
    ["piercing", 0.6, -24],
] as const)("retains the measured %s Arcade circle at any density", (variant, diameter, top) => {
    for (const resolution of [1, 2, 4]) {
        const sprite = { scaleX: 1 / resolution, displayOriginX: 37, displayOriginY: 19, setCircle: vi.fn(), setScale: vi.fn() }
        configureArrow(sprite as unknown as Phaser.Physics.Arcade.Sprite, variant)
        const [scale] = sprite.setScale.mock.calls[0]
        const [radius, x, y] = sprite.setCircle.mock.calls[0]
        expect(radius * 2 * scale).toBeCloseTo(diameter, 10)
        expect((x - sprite.displayOriginX) * scale).toBe(0)
        expect((y - sprite.displayOriginY) * scale).toBeCloseTo(top, 10)
    }
})
