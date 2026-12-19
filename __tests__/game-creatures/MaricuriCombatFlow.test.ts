import { afterEach, expect, it, vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const p = (await import("../support/phaserRuntimeStub")).createPhaserRuntimeStub()
    Object.assign(p.Math as object, { Easing: { Quadratic: { Out: (t: number) => t * (2 - t) } } })
    Object.assign(globalThis, { Phaser: p })
    return p
})
vi.mock("phaser", () => new Proxy({ default: runtime }, { get: (o, k) => (k === "default" ? o.default : runtime[k]), has: () => true }))

import { setup, detonation } from "../support/maricuriArena"
import { EventBus } from "../../src/game/tools/EventBus"
import { Dot } from "../../src/game/objects/StatusEffect/Dot"
import { Maricuri } from "../../src/game/creature/classes/Maricuri"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { fxTextures } from "../support/fxTextures"
import { maricuriVisuals } from "../../src/game/fx/visual/EffectVisualRegistry"
import {
    MARICURI_BIG_FLASK_FLIGHT_MS as flight,
    MARICURI_BIG_FLASK_CLOUD_DURATION_MS as duration,
    MARICURI_BIG_FLASK_CLOUD_TICK_RATE_MS as period,
    MARICURI_BIG_FLASK_CLOUD_RADIUS as large,
    MARICURI_SMALL_FLASK_SCALE,
    MARICURI_SMALL_FLASK_RADIUS as small,
    calculateMaricuriCloudTickDamage,
    calculateMaricuriFlaskTickDamage,
    MARICURI_RELEASE_POINTS,
} from "../../src/game/creature/classes/MaricuriAlchemy"

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

it("ignores atlas duration, trim and resolution for launch, arrival and pulse timing", () => {
    const { unit, scene, tick, live, target } = setup()
    Object.assign(scene, {
        textures: {
            get(key: string) {
                const texture = fxTextures.get(key)!
                const atlas = texture.customData
                atlas.meta.resolution *= 2
                atlas.clips.play.duration *= 5
                for (const frame of atlas.animations.play) atlas.frames[frame].spriteSourceSize.x += 13
                return texture
            },
        },
    })
    unit.landAttack()
    const [sprite] = live
    expect(sprite.x).toBe(unit.x)
    expect(sprite.originX).toBe(0.5)
    sprite.emit("animationcomplete")
    tick(flight)
    expect(sprite.x).toBe(300)
    expect(sprite.y).toBe(300)
    expect(live.size).toBe(1)
    tick(detonation - flight)
    tick(1)
    expect(target.statusEffects.size).toBe(1)
})

it("keeps a priming flask and an existing cloud after the caster dies with a surviving ally", () => {
    const { unit, scene, tick, target, arena } = setup()
    arena.addPlayer(new Maricuri(scene, "ally"), 310, 465)
    unit.landAttack()
    tick(detonation)
    unit.castAbility()
    tick(flight)
    unit.die()
    expect(scene.state).toBe("fighting")
    tick(detonation - flight)
    tick(1)
    const sources = [...target.statusEffects].map((dot) => (dot as Dot).abilityName)
    expect(sources).toContain(unit.abilityName)
    expect(sources.filter((name) => name === "Acid Flask")).toHaveLength(1 + Math.floor((detonation + 1) / period))
})

it("clamps to the four arena corners without shifting the center to fit the gas", () => {
    const { unit, scene, tick, live, point } = setup()
    const { left, top, right, bottom } = scene.arena.gridBounds
    for (const x of [left, right])
        for (const y of [top, bottom]) {
            point.mockReturnValue({ x: x + (x === left ? -10 : 10), y: y + (y === top ? -10 : 10) })
            unit.castAbility()
            const [flask] = live
            tick(detonation)
            const gas = [...live].find((sprite) => sprite !== flask)!
            expect([gas.x, gas.y]).toEqual([x, y])
            tick(duration)
        }
})

it("filters untargetable enemies and includes summons without extra random picks", () => {
    const { unit, scene, tick, target, arena } = setup()
    unit.landAttack()
    target.canBeTargeted = false
    const summon = MonsterRegistry.create("skeleton", scene)
    arena.enemyTeam.minions.add(summon)
    summon.refreshStats()
    summon.teleportTo(300, 300)
    const pick = vi.spyOn(Phaser.Math.RND, "pick")
    tick(detonation)
    tick(1)
    expect(target.statusEffects.size).toBe(0)
    expect(summon.statusEffects.size).toBe(1)
    expect(pick).not.toHaveBeenCalled()
})

it.each([false, true])("follows the fixed arc across speed changes, cast=%s", (cast) => {
    const { unit, target, tick, live } = setup()
    const hit = vi.spyOn(unit, "onHit"),
        damage = vi.spyOn(target, "takeDamage")
    if (cast) unit.castAbility()
    else unit.landAttack()
    expect(hit).toHaveBeenCalledTimes(cast ? 0 : 1)
    const [sprite] = live
    expect(sprite.x).toBe(unit.x)
    const y = sprite.y
    target.setPosition(500, 500)
    target.active = false
    for (let i = 1; i <= 4; i++) {
        const speed = (i % 2) + 1,
            t = i / 4
        tick(flight / 4 / speed, speed)
        expect(sprite.y).toBeCloseTo(y + (300 - y) * t * (2 - t) - Math.sin(t * Math.PI) * 26 * (cast ? 1 : MARICURI_SMALL_FLASK_SCALE))
    }
    tick(detonation - flight - 1)
    expect(live.size).toBe(1)
    tick(1)
    expect(live.size).toBe(2)
    expect([...live].every((o) => o.x === 300 && o.y === 300)).toBe(true)
    expect(damage).not.toHaveBeenCalled()
    tick(duration + 1)
    expect(target.statusEffects.size).toBe(0)
    expect(live.size).toBe(0)
})

it.each(Object.entries(MARICURI_RELEASE_POINTS))("launches from %s in world coordinates", (name, hand) => {
    const { unit, live } = setup()
    Object.assign(unit, {
        frame: { name },
        displayOriginX: 10,
        displayOriginY: 20,
        getWorldTransformMatrix: () => ({ transformPoint: (x: number, y: number) => ({ x: x + 300, y: y + 400 }) }),
    })
    if (name.startsWith("casting")) unit.castAbility()
    else unit.landAttack()
    expect([...live][0].x).toBeCloseTo(hand!.x + 290)
    expect([...live][0].y).toBeCloseTo(hand!.y + 380)
})

it.each([maricuriVisuals.smallBurst, maricuriVisuals.largeBurst])("shows $id breaking before dispersion at 20 FPS and 2x", (burst) => {
    const { unit, tick, live } = setup()
    if (burst === maricuriVisuals.smallBurst) unit.landAttack()
    else unit.castAbility()
    const [flask] = live
    const setFrame = vi.fn()
    Object.assign(flask, { setFrame })
    const rawDelta = 1000 / 20, speed = 2
    for (let elapsed = 0; elapsed + rawDelta * speed < detonation; elapsed += rawDelta * speed) tick(rawDelta, speed)
    expect(live.size).toBe(1)
    setFrame.mockClear()
    tick(rawDelta, speed)
    expect(live.size).toBe(2)
    const { animations, clips } = fxTextures.get(burst.textureKey)!.customData
    expect(setFrame).toHaveBeenLastCalledWith(burst.firstFrame)
    setFrame.mockClear()
    tick(rawDelta, speed)
    expect(live.has(flask)).toBe(true)
    const index = Math.floor((rawDelta * speed * animations.play.length) / clips.play.duration)
    expect(index).toBeGreaterThan(0)
    expect(setFrame).toHaveBeenLastCalledWith(animations.play[index])
    tick(rawDelta, speed)
    expect(live.has(flask)).toBe(false)
    expect(live.size).toBe(1)
})

it("deals the first Acid Flask damage only through the Dot on a live target at the center", () => {
    const { unit, target, tick } = setup()
    const damage = vi.spyOn(target, "takeDamage")
    unit.landAttack()
    tick(detonation - 1)
    tick(1)
    expect(target.active).toBe(true)
    expect(damage).not.toHaveBeenCalled()
    tick(1)
    const [dot] = target.statusEffects
    expect(dot).toBeInstanceOf(Dot)
    expect(damage).not.toHaveBeenCalled()
    dot.update(1)
    expect(damage).toHaveBeenCalledOnce()
    expect(damage).toHaveBeenCalledWith(expect.any(Number), unit, "poison", expect.any(Boolean), true, "Acid Flask")
})

it.each([small, large])("reevaluates inclusive radius %s, keeps existing poison on exit", (radius) => {
    const { unit, target, tick, scene } = setup()
    if (radius === small) unit.landAttack()
    else unit.castAbility(0.5)
    tick(detonation)
    expect(target.statusEffects.size).toBe(0)
    target.setPosition(300 + radius + 0.01, 300)
    tick(period * 0.4)
    expect(target.statusEffects.size).toBe(0)
    target.setPosition(300 + radius, 300)
    tick(period * 0.6)
    const dots = [...target.statusEffects] as Dot[]
    expect(dots).toHaveLength(1)
    expect(dots[0].tickDamage).toBe(
        radius === small ? calculateMaricuriFlaskTickDamage(unit.abilityPower) : calculateMaricuriCloudTickDamage(unit.abilityPower, 0.5)
    )
    target.setPosition(300 + radius + 1, 300)
    tick(period)
    expect([...target.statusEffects]).toEqual(dots)
    const fx = vi.spyOn(scene, "onHitFx"),
        damage = vi.spyOn(target, "takeDamage")
    dots[0].update(1)
    expect(damage).toHaveBeenCalledOnce()
    expect(fx.mock.calls[0][0]).toBe("poison")
})

it("retains all applications including the last boundary after sprites vanish", () => {
    const { unit, target, tick, live } = setup()
    unit.landAttack()
    unit.castAbility()
    for (const o of live) o.destroy()
    tick(detonation + 1)
    expect(live.size).toBe(2)
    const [a, b] = live
    a.destroy()
    b.setActive(false)
    unit.active = false
    tick(duration + period)
    const sources = [...target.statusEffects].map((dot) => (dot as Dot).abilityName)
    for (const name of ["Acid Flask", unit.abilityName])
        expect(sources.filter((n) => n === name)).toHaveLength(1 + Math.floor(duration / period))
    expect(live.size).toBe(0)
})
