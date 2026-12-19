import { expect, it } from "vitest"
import { effects } from "../../scripts/fx-rig/effects"
import { compose } from "../../scripts/fx-rig/compose"
import { paladinVisuals, EffectVisualRegistry } from "../../src/game/fx/visual/EffectVisualRegistry"
import { fxTextures } from "../support/fxTextures"

it.each(Object.values(paladinVisuals))("exports every $id frame in order with stable anchor and timing", (visual) => {
    const matches = effects.filter((r) => r.id === visual.id)
    expect(matches).toHaveLength(1)
    const [rig] = matches
    const atlas = fxTextures.get(visual.textureKey)!.customData
    expect(EffectVisualRegistry.get(visual.textureKey)).toBe(visual)
    expect(atlas.meta.anchor).toEqual(rig.anchor)
    const flight = visual === paladinVisuals.flight
    expect(rig.clip.loop).toBe(flight)
    expect(rig.clip.count / rig.clip.fps).toBe((flight ? 8 : visual === paladinVisuals.cross ? 10 : 16) / 15)
    expect(atlas.animations.play).toEqual(Array.from({ length: rig.clip.count }, (_, i) => `${rig.id}-${i}`))
    const frames = atlas.animations.play.map((_: string, i: number) => compose(rig, i))
    expect(new Set(frames).size).toBe(rig.clip.count)
    for (let i = rig.clip.count - 1; i >= 0; i--) expect(compose(rig, i)).toBe(frames[i])
})
