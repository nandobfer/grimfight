import { ednoArena } from "../support/ednoArena"
import { afterEach, expect, it } from "vitest"
import { EventBus } from "../../src/game/tools/EventBus"
import { EDNO_AEGIS_DURATION_MS, EDNO_DIE_FACES, EDNO_SHIELD_WIDTH } from "../../src/game/creature/classes/EdnoAegis"
import { ednoVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"

afterEach(() => {
    EventBus.emit("gamestate", "idle")
})

it.each([false, true])("blocks on the actual Arcade step, including reverse registration %s", (reverse) => {
    const a = ednoArena(EDNO_DIE_FACES, "right", reverse)
    const shieldOnly = a.live()
    for (const team of [a.enemy, a.enemy.minions]) {
        const shot = a.fire(team)
        for (let i = 0; shot.active && i < 24; i++) a.step()
        expect(shot.active).toBe(false)
        expect(shot.listenerCount("destroy")).toBe(0)
        expect(a.damage).not.toHaveBeenCalled()
        expect(a.onHitFx).toHaveBeenCalledOnce()
        expect(a.pieces.filter((p) => p.active)).toHaveLength(EDNO_DIE_FACES + 1)
        const impact = a.pieces.at(-1)!
        expect(impact.texture.key).toBe(ednoVisuals.impact.textureKey)
        expect(impact.frame.name).toBe(ednoVisuals.impact.firstFrame)
        expect(a.live()).toEqual({ ...shieldOnly, stateListeners: shieldOnly.stateListeners + 1, roundFx: shieldOnly.roundFx + 1 })
        impact.emit("animationcomplete")
        expect(a.live()).toEqual(shieldOnly)
        a.onHitFx.mockClear()
    }
    for (const team of [a.player, a.player.minions]) {
        const shot = a.fire(team)
        for (let i = 0; i < 14; i++) a.step()
        expect(shot.active).toBe(true)
        expect(shot.x).toBeLessThan(a.zones[0].body!.left)
        shot.destroy(true)
    }
    expect(a.onHitFx).not.toHaveBeenCalled()
    a.events.emit("update", 0, EDNO_AEGIS_DURATION_MS)
    expect(a.live()).toEqual(a.baseline)
    const late = a.fire()
    for (let i = 0; i < 13; i++) a.step()
    expect(late.active).toBe(true)
    late.destroy(true)
})

it("keeps rectangular corners valid beyond the crescent tips", () => {
    const a = ednoArena(1, "right")
    const edge = 200 + EDNO_SHIELD_WIDTH / 2
    const shot = a.fire(a.enemy, edge - 1),
        miss = a.fire(a.enemy, edge + 20)
    for (let i = 0; i < 14; i++) a.step()
    expect(shot.active).toBe(false)
    expect(miss.active).toBe(true)
    miss.destroy(true)
    a.dispose()
})

it("keeps the first registered overlap ahead of a coincident wall collider", () => {
    const a = ednoArena(1, "right")
    const [zone] = a.zones
    // Exactly the same static bounds for both pairs, with the aegis registered first.
    Object.assign(a.scene, { walls: zone })
    const shot = a.fire()
    for (let i = 0; shot.active && i < 18; i++) a.step()
    expect(shot.scene).toBeUndefined()
    expect(a.onHitFx).toHaveBeenCalledOnce()
    expect(a.pieces.at(-1)?.texture.key).toBe(ednoVisuals.impact.textureKey)
    a.dispose()
    expect(a.live()).toEqual(a.baseline)
})

it("still destroys the shot and plays the localized contact if elemental feedback fails", () => {
    const a = ednoArena(1, "right")
    a.onHitFx.mockImplementation(() => {
        throw Error("missing element")
    })
    const shot = a.fire()
    for (let i = 0; i < 14; i++) a.step()
    expect(a.onHitFx).toHaveBeenCalledOnce()
    expect(shot.active).toBe(false)
    expect(a.pieces.at(-1)?.texture.key).toBe(ednoVisuals.impact.textureKey)
    a.dispose()
    expect(a.live()).toEqual(a.baseline)
})
