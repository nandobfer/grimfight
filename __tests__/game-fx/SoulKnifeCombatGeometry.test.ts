import { it, expect, vi } from "vitest"
import { configureSoulKnife } from "../../src/game/fx/SoulKnifeCombatGeometry"

it.each([
    [1, 0, 0],
    [0.5, 84, 20],
    [0.25, 13, 78],
])("restores world contact at scale %s", (scaleX, displayOriginX, displayOriginY) => {
    const setCircle = vi.fn()
    configureSoulKnife({ scaleX, displayOriginX, displayOriginY, setCircle } as unknown as Phaser.Physics.Arcade.Sprite)
    const [radius, x, y] = setCircle.mock.calls[0]
    expect(radius * scaleX * 2).toBeCloseTo(0.2)
    expect((x - displayOriginX) * scaleX).toBeCloseTo(0)
    expect((y - displayOriginY) * scaleX).toBeCloseTo(-8)
})
