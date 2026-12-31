import { afterEach, expect, it, vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const p = (await import("../support/phaserRuntimeStub")).createPhaserRuntimeStub()
    Object.assign(p.Math as object, { Easing: { Quadratic: { Out: (t: number) => t * (2 - t) } } })
    Object.assign(globalThis, { Phaser: p })
    return p
})
vi.mock("phaser", () => new Proxy({ default: runtime }, { get: (o, k) => (k === "default" ? o.default : runtime[k]), has: () => true }))

import { setup, detonation } from "../support/maricuriArena"
import { clearLine } from "../../src/game/systems/Adventure/AdventureGeometry"
import type { Point, Rect } from "../../src/game/systems/Adventure/AdventureTypes"
import { EventBus } from "../../src/game/tools/EventBus"
import { DamageChart } from "../../src/game/tools/DamageChart"
import { Dot } from "../../src/game/objects/StatusEffect/Dot"
import { Maricuri } from "../../src/game/creature/classes/Maricuri"
import { Bolor } from "../../src/game/creature/classes/Bolor"
import { LichBane } from "../../src/game/systems/Items/artifact/LichBane"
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

it("só o primeiro contato do frasco básico infecta Maricuri, mesmo com as duas nuvens sobre Bolor", () => {
    const { arena, scene, unit, target, tick } = setup()
    arena.enemyTeam.remove(target)
    Object.assign(arena.enemyTeam, { activeTraits: [] })
    const bolor = arena.addEnemy(new Bolor(scene, "bolor"), 300, 300)
    vi.spyOn(bolor, "randomPointAround").mockReturnValue({ x: 300, y: 300 })
    const spores = () => bolor.spores(new Map([[unit, unit.id]]))
    unit.target = bolor
    unit.gainMana(unit.maxMana)
    tick(detonation)
    tick(1)
    expect(bolor.statusEffects.size).toBeGreaterThan(0)
    expect(spores()).toEqual([])
    unit.landAttack()
    expect(spores()).toEqual([])
    tick(detonation)
    tick(1)
    expect(spores()).toEqual([{ target: unit.id, count: 1 }])
    const hp = bolor.health
    for (let i = 0; i < 3; i++) {
        tick(period)
        bolor.selfUpdate(period)
    }
    expect(bolor.health).toBeLessThan(hp)
    expect(spores()).toEqual([{ target: unit.id, count: 1 }])
    const before = unit.health
    bolor.gainMana(bolor.maxMana)
    expect(unit.health).toBeLessThan(before)
})

it.each([0.05, 0.8])('checks only the remaining flask path when a door closes at %s of flight time', fraction => {
    const { unit, tick } = setup()
    const walls: Rect[] = []
    Object.assign(unit, {control: {clearLine: (a: Point, b: Point) => clearLine(a,b,walls)}})
    unit.castAbility()
    tick(flight * fraction)
    walls.push({x:200,y:360,width:200,height:10})
    tick(flight * (1-fraction))
    const [flask] = unit.alchemy().flasks
    expect(flask.phase).toBe('priming')
    if (fraction < 0.5) {
        expect(flask.point.y).toBeGreaterThan(370)
        expect(flask.point.y).toBeCloseTo(370, 1)
    } else expect(flask.point).toEqual({x:300,y:300})
})

it("keeps Lich Bane through a missed flask and spends it on the next basic cloud's first valid contact", () => {
    const { unit, scene, target, tick } = setup()
    unit.equipItem(new LichBane(scene), true)
    unit.refreshStats()
    unit.target = target
    unit.minDamageMultiplier = unit.maxDamageMultiplier = 1
    unit.critChance = -1
    target.armor = 0
    const hp = target.health = 10000
    unit.startCastingAbility()
    unit.landAttack()
    expect(target.health).toBe(hp)
    target.teleportTo(300 + large + 1, 300)
    tick(detonation)
    tick(duration)
    expect(target.health).toBe(hp)
    expect(unit.pendingAttackBonuses.size).toBe(1)
    unit.landAttack()
    tick(detonation)
    target.teleportTo(300 + small + 0.01, 300)
    tick(1)
    expect(target.health).toBe(hp)
    target.teleportTo(300 + small, 300)
    tick(period)
    expect(hp - target.health).toBeCloseTo(2 * unit.abilityPower)
    expect(unit.pendingAttackBonuses.size).toBe(0)
    unit.emit("cast")
    tick(period)
    expect(unit.pendingAttackBonuses.size).toBe(1)
})

it("credits Lich Bane on first contact when Maricuri casts during the basic flask's flight", () => {
    const { unit, scene, target, tick, arena } = setup()
    unit.equipItem(new LichBane(scene), true)
    unit.refreshStats()
    unit.target = target
    unit.minDamageMultiplier = unit.maxDamageMultiplier = 1
    unit.critChance = -1
    target.armor = target.shield = 0
    const hp = target.health = 10000
    const chart = new DamageChart(arena.playerTeam)
    Object.assign(arena.playerTeam, { damageChart: chart })

    unit.landAttack()
    expect(unit.pendingAttackBonuses.size).toBe(0)
    tick(flight / 2)
    unit.gainMana(unit.maxMana)
    expect(unit.pendingAttackBonuses.size).toBe(1)
    tick(detonation - flight / 2)
    expect(target.health).toBe(hp)

    // Keep showDamageText real and inspect its container, counting the outline and face as one number.
    class TextLayer extends Phaser.GameObjects.Sprite {
        text = ""
        setText(text: string) { this.text = text; return this }
        setShadow() { return this }
    }
    const numbers: (Phaser.GameObjects.Sprite & { layers: TextLayer[] })[] = []
    Object.assign(scene.add, {
        text: (x: number, y: number) => new TextLayer(scene, x, y, ""),
        container: (x: number, y: number, layers: TextLayer[]) => {
            const entry = Object.assign(new Phaser.GameObjects.Sprite(scene, x, y, ""), { layers })
            numbers.push(entry)
            return entry
        },
    })
    target.teleportTo(300 + small / 2, 300 + small / 2)
    tick(1)
    const expected = 2 * unit.abilityPower
    expect(numbers).toHaveLength(1)
    const [entry] = numbers
    const front = entry.layers[1]
    expect(front.text).toBe(String(Math.round(expected)))
    expect(front.tint).toBe(0x6600aa) // dark
    for (const object of [entry, front]) {
        expect(object.active && object.visible).toBe(true)
        expect(object.alpha).toBeGreaterThan(0)
        expect(object.scale).toBeGreaterThan(0)
    }
    // The arena stub picks the midpoint of the horizontal jitter range.
    expect(entry.x + front.x).toBe(target.x)
    expect(entry.y + front.y).toBe(target.y - 18)
    expect(hp - target.health).toBeCloseTo(expected)
    expect(unit.pendingAttackBonuses.size).toBe(0)
    chart.flush()
    expect(chart.getState().damage[0].details.find(d => d.name === "Lich Bane")?.magical).toBeCloseTo(expected)
})

it("neither the flask that filled mana nor its spell cloud consumes the resulting cast", () => {
    const { unit, scene, target, tick } = setup()
    unit.equipItem(new LichBane(scene), true)
    unit.refreshStats()
    unit.target = target
    unit.mana = unit.maxMana - unit.manaPerAttack
    unit.landAttack()
    expect(unit.pendingAttackBonuses.size).toBe(1)
    tick(detonation)
    tick(1)
    expect(target.statusEffects.size).toBe(2)
    expect(unit.pendingAttackBonuses.size).toBe(1)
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
