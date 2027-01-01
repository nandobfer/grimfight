import { solarArena } from "../support/solarArena"
import { expect, it, vi } from "vitest"
import { AdventureUrielEffects } from "../../src/game/systems/Adventure/Multiplayer/AdventureUrielEffects"
import { slamMs, sealPeriod } from "../../src/game/creature/classes/UrielRules"
import type { LightParams } from "../../src/game/fx/FxSprite"

it("rebuilds a fixed seal in the dungeon emitter from the current phase without replaying the flash", () => {
    const host = solarArena(),
        guest = solarArena()
    const send = new AdventureUrielEffects([host.hero]),
        receive = new AdventureUrielEffects([guest.hero])
    const signature = vi.fn(),
        emitLight = vi.fn<(sprite: Phaser.GameObjects.Sprite, params: LightParams) => void>()
    Object.assign(guest.scene, { visualEmitter: { signature, emitLight } })
    Object.defineProperty(guest.scene, "isAdventureReplica", { value: true })
    const sync = () => {
        receive.apply(send.capture())
        receive.sync()
    }
    host.fill()
    host.tick(slamMs - 1)
    sync()
    expect(signature).toHaveBeenCalledWith(guest.hero, expect.objectContaining({ intensity: expect.any(Number) }))
    expect(emitLight).not.toHaveBeenCalled()
    host.tick(1)
    sync()
    const [seal, params] = emitLight.mock.calls[0]
    const peak = params.intensity
    host.tick(sealPeriod / 2)
    guest.hero.teleportTo(500, 500)
    sync()
    expect(emitLight).toHaveBeenCalledOnce()
    expect(params.intensity).toBeLessThan(peak)
    expect([seal.x, seal.y]).toEqual([host.hero.x, host.hero.y])
    receive.apply()
    receive.sync()
    expect(seal.active).toBe(false)
    sync()
    expect(emitLight.mock.calls[1][1].intensity).toBeCloseTo(params.intensity)
    expect(guest.damage).not.toHaveBeenCalled()
    receive.dispose()
    expect(guest.sprites.every((s) => !s.active)).toBe(true)
    expect(signature).toHaveBeenLastCalledWith(guest.hero)
})
