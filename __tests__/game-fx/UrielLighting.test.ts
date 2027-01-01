import { solarArena } from "../support/solarArena"
import { expect, it } from "vitest"
import { GraphicsQualityController } from "../../src/game/systems/Graphics/GraphicsQualityController"
import { sealPeriod, sealTicks, slamMs } from "../../src/game/creature/classes/UrielRules"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { Titanresolve } from "../../src/game/systems/Items/completed/Titanresolve"

function litArena(webgl = true) {
    const arena = solarArena()
    const lamps = new Set<Phaser.GameObjects.Light>()
    let created = 0
    const quality = new GraphicsQualityController<Phaser.GameObjects.Light>({
        bus: { on() {}, off() {}, emit() {} },
        storage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
        capabilities: { webgl },
        lights: {
            add(x, y, radius, color, intensity) {
                created++
                const lamp = {
                    x,
                    y,
                    radius,
                    color,
                    intensity,
                    setPosition(this: { x: number; y: number }, x: number, y: number) {
                        this.x = x
                        this.y = y
                    },
                } as unknown as Phaser.GameObjects.Light
                lamps.add(lamp)
                return lamp
            },
            remove: (lamp) => lamps.delete(lamp),
        },
    })
    quality.setPreset("high")
    arena.scene.graphicsQuality = quality
    return { ...arena, quality, lamps, created: () => created }
}

it("only illuminates a visible team member during preparation and drops the idle listener on removal", () => {
    const { scene, events, lamps, tick, addPlayer, hero } = litArena()
    hero.destroy()
    scene.state = "idle"
    events.emit("gamestate", "idle")
    const before = events.listenerCount("postupdate")
    const unit = CharacterRegistry.create("uriel", scene, "bench")
    Object.assign(unit, { team: undefined })
    tick(1)
    expect(lamps.size).toBe(0)
    addPlayer(unit, 100, 100)
    tick(1)
    expect(lamps.size).toBe(1)
    unit.setVisible(false)
    tick(1)
    expect(lamps.size).toBe(0)
    unit.setVisible(true)
    tick(1)
    expect(lamps.size).toBe(1)
    unit.destroy()
    expect(lamps.size).toBe(0)
    expect(events.listenerCount("postupdate")).toBe(before)
})

it("scales the existing light through Titan growth and removal", () => {
    const { scene, tick, hero, lamps } = litArena()
    const item = new Titanresolve(scene)
    item.applyModifier(hero)
    tick(1)
    const [lamp] = lamps
    const radius = lamp.radius
    const initial = hero.radius
    for (let i = 0; i < 100 && hero.radius === initial; i++) hero.emit("damage-taken", 1)
    tick(1)
    expect(lamp.radius).toBeGreaterThan(radius)
    expect(lamp.radius / radius).toBeCloseTo(hero.radius / initial)
    item.removeFrom(hero)
    tick(1)
    expect(lamp.radius).toBeCloseTo(radius)
})

it("tracks the post-physics position, crowd and scale, releases and reacquires without accumulating lights", () => {
    const { tick, events, hero, victim, lamps, quality, created } = litArena()
    tick(10)
    const [lamp] = lamps
    const { radius, intensity } = lamp
    events.emit("update", 20, 10)
    hero.setPosition(victim.x, victim.y).setScale(hero.scale * 1.5)
    events.emit("postupdate")
    expect([lamp.x, lamp.y]).toEqual([hero.x, hero.y])
    expect(lamp.radius).toBeCloseTo(radius * 1.5)
    expect(lamp.intensity).toBeGreaterThan(intensity)
    for (let i = 0; i < 100; i++) tick(1)
    expect(created()).toBe(1)
    quality.setPreset("low")
    tick(1)
    expect(lamps.size).toBe(0)
    quality.setPreset("normal")
    tick(1)
    expect(lamps.size).toBe(1)
    events.emit("gamestate", "idle")
    expect(lamps.size).toBe(0)
    expect(events.listenerCount("postupdate")).toBe(0)
})

it("keeps a single fixed lamp from slam through the last frame of each seal", () => {
    const { tick, hero, lamps, fill, sprites, events } = litArena()
    fill()
    tick(1)
    expect(lamps.size).toBe(1)
    const [personal] = lamps
    const initial = personal.intensity
    tick(slamMs - 2)
    expect(personal.intensity).toBeGreaterThan(initial)
    expect(lamps.size).toBe(1)
    tick(1)
    const [, seal] = lamps
    const flash = seal.intensity
    const { x, y } = hero
    expect(flash).toBeGreaterThan(personal.intensity)
    hero.teleportTo(x + 20, y)
    tick(sealPeriod / 2)
    expect([seal.x, seal.y]).toEqual([x, y])
    expect(seal.intensity).toBeLessThan(flash)
    const low = seal.intensity
    tick(sealPeriod / 2)
    expect(seal.intensity).toBeGreaterThan(low)
    const sprite = sprites.find((s) => s.texture.key === "fx-uriel-consecrated-ground")!
    fill()
    tick(slamMs)
    expect(lamps.size).toBe(3)
    tick((sealTicks - 1) * sealPeriod - slamMs)
    expect(hero.solar.seals).toHaveLength(1)
    expect(sprite.active).toBe(true)
    expect(lamps.has(seal)).toBe(true)
    sprite.emit("animationcomplete")
    expect(lamps.has(seal)).toBe(false)
    expect(lamps.size).toBe(2)
    events.emit("gamestate", "idle")
    expect(lamps.size).toBe(0)
})

it.each(["canvas", "saturated"])("keeps visible impact and damage without a light slot: %s", (mode) => {
    const { quality, lamps, tick, fill, sprites, victim } = litArena(mode !== "canvas")
    if (mode === "saturated") quality.lightBudget.setLimit(0)
    const hp = victim.health
    fill()
    tick(slamMs)
    expect(victim.health).toBeLessThan(hp)
    expect(lamps.size).toBe(0)
    for (const effect of ["wing-glow", "radiant-heat", "celestial-wrath", "consecrated-ground"])
        expect(sprites.find((s) => s.texture.key === `fx-uriel-${effect}`)?.visible).toBe(true)
})
