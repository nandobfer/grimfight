import { solarArena } from "../support/solarArena"
import { expect, it, vi } from "vitest"
import { AdventureUrielEffects } from "../../src/game/systems/Adventure/Multiplayer/AdventureUrielEffects"
import { sealPeriod, sealTicks, slamMs } from "../../src/game/creature/classes/UrielRules"
import { urielVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import { installAnimationClock } from "../support/phaserAnimationClock"

it("recovers the dissolution at its current age across a lost final second", () => {
    const a = solarArena(),
        b = solarArena()
    const host = new AdventureUrielEffects([a.hero]),
        guest = new AdventureUrielEffects([b.hero])
    a.fill()
    a.tick(slamMs + (sealTicks - 1) * sealPeriod - 100)
    guest.apply(host.capture())
    guest.sync()
    const seal = b.sprites.find((s) => s.texture.key === urielVisuals.seal.textureKey)!
    const key = urielVisuals.end.createAnimation(seal)
    const { clip } = urielVisuals.end.atlas(b.scene.textures)
    const clock = installAnimationClock(seal, [{ key, frames: clip.count, frameRate: clip.fps }])
    const play = vi.spyOn(seal, "play")
    const age = 125
    a.tick(sealPeriod + 100)
    a.tick(age)
    guest.apply(host.capture())
    guest.sync()
    guest.apply(host.capture())
    guest.sync()
    expect(play).toHaveBeenCalledOnce()
    expect(clock.state.currentAnim?.key).toBe(key)
    expect(clock.state.currentFrame?.index).toBe(1 + Math.floor((age * clip.fps) / 1000))
    expect(clock.state.accumulator).toBeCloseTo(age % (1000 / clip.fps))
    for (let ms = age; ms < (1000 * clip.count) / clip.fps; ms += 5) clock.step(5)
    expect(seal.active).toBe(false)
    expect(b.damage).not.toHaveBeenCalled()
    guest.dispose()
})
it("reconciles replicated areas by occurrence without simulating them", () => {
    const a = solarArena(),
        b = solarArena()
    a.fill()
    a.tick(slamMs)
    const host = new AdventureUrielEffects([a.hero]),
        guest = new AdventureUrielEffects([b.hero])
    const rows = host.capture()!
    guest.apply(rows)
    guest.sync()
    guest.sync()
    expect(b.sprites).toHaveLength(4)
    expect(b.damage).not.toHaveBeenCalled()
    expect(b.hero.solar.seals).toHaveLength(0)
    rows[0].state.seals[0].radius = NaN
    guest.apply(rows)
    guest.sync()
    expect(b.sprites.every((s) => !s.active)).toBe(true)
    guest.dispose()
})
