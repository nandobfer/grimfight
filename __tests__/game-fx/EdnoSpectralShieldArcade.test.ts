import { ednoArena } from "../support/ednoArena"
import { afterEach, expect, it, vi } from "vitest"
import Phaser from "phaser"
import type { Creature } from "../../src/game/creature/Creature"
import { HolyShield } from "../../src/game/objects/Projectile/HolyShield"
import { EdnoSpectralShield } from "../../src/game/fx/EdnoSpectralShield"
import { EventBus } from "../../src/game/tools/EventBus"
import {
    EDNO_AEGIS_DURATION_MS, EDNO_DIE_FACES, EDNO_SHIELD_WIDTH,
    EDNO_SHIELD_BULGE, EDNO_SHIELD_FRONT_DISTANCE, EDNO_SHIELD_STACK_OFFSET,
} from "../../src/game/creature/classes/EdnoAegis"
import { ednoVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.unstubAllGlobals()
})

it.each([1, -1])("breaks a two-rim tie using the incoming direction %i before HolyShield reverses", (direction) => {
    vi.stubGlobal("Phaser", Phaser)
    const a = ednoArena(2, "right")
    a.shield.cleanup() // The projectile's victim overlap must be registered before the new aegis.
    const rear = a.owner.x + EDNO_SHIELD_FRONT_DISTANCE + EDNO_SHIELD_BULGE / 2
    const tie = rear + EDNO_SHIELD_STACK_OFFSET / 2
    const y = a.owner.y
    const victim = Object.assign(a.scene.add.zone(tie, y, 2, 10), { takeDamage: vi.fn() })
    a.scene.physics.add.existing(victim, true)
    a.player.add(victim)
    const shooter = { team: a.enemy, getEnemyTeam: () => a.player, calculateDamage: () => ({ value: 1, crit: false }) }
    const shot = new HolyShield(a.scene, tie, y, shooter as unknown as Creature)
    shot.fireAtAngle(direction > 0 ? 0 : Math.PI, tie - direction * 2 * shot.speed / 60, y)
    a.step()
    expect(victim.takeDamage).not.toHaveBeenCalled()
    const body = shot.body
    expect(body.velocity.x * direction).toBeGreaterThan(0)
    new EdnoSpectralShield(a.owner as unknown as Creature, 2, a.ended)
    // Move Edno behind the launch point so the bounce reverses, leaving the cast zone fixed.
    a.owner.body!.reset(tie - direction * 40, y)
    a.step()
    expect(victim.takeDamage).toHaveBeenCalledOnce()
    expect(body.velocity.x * direction).toBeLessThan(0)
    expect(shot.active).toBe(false)
    expect(a.damage).not.toHaveBeenCalled()
    expect(a.onHitFx).toHaveBeenCalledExactlyOnceWith("holy", expect.closeTo(tie), y)
    const impact = a.pieces.at(-1)!
    expect(impact.texture.key).toBe(ednoVisuals.impact.textureKey)
    expect(impact.x).toBeCloseTo(direction > 0 ? rear : rear + EDNO_SHIELD_STACK_OFFSET)
    expect(impact.y).toBeCloseTo(y)
    expect(impact.rotation).toBeCloseTo(0)
    victim.destroy()
    a.dispose()
    expect(a.live()).toEqual(a.baseline)
})

it("places each flash on the struck rim and aligns it with the local normal up to the zone edge", () => {
    const a = ednoArena(EDNO_DIE_FACES, "right")
    const span = EDNO_SHIELD_WIDTH / 2
    for (const [index, dy] of [[0, -span / 2], [1, span / 3], [EDNO_DIE_FACES - 1, span - 0.05]]) {
        const center = a.owner.x + EDNO_SHIELD_FRONT_DISTANCE + index * EDNO_SHIELD_STACK_OFFSET
        const rim = center + EDNO_SHIELD_BULGE * (0.5 - (dy / span) ** 2)
        const y = a.owner.y + dy
        // Launch just off the rim; position the physical core, accounting for the arrow's art offset.
        const shot = a.fire(a.enemy, y, rim + 2)
        shot.y -= (shot.body.offset.y - shot.displayOriginY) * shot.scaleY
        shot.setVelocity(-60, 0)
        a.step()
        expect(shot.active).toBe(false)
        expect(a.damage).not.toHaveBeenCalled()
        const impact = a.pieces.at(-1)!
        expect(impact.texture.key).toBe(ednoVisuals.impact.textureKey)
        expect(impact.x).toBeCloseTo(rim)
        expect(impact.y).toBeCloseTo(y)
        expect(impact.rotation).toBeCloseTo(Math.atan(2 * EDNO_SHIELD_BULGE * dy / (span * span)))
    }
    a.dispose()
    expect(a.live()).toEqual(a.baseline)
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
