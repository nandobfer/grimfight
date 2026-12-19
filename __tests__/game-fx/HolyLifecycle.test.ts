import { afterEach, expect, it, vi } from "vitest"
import { FakeEmitter, FakeScene, FakeSprite } from "../support/fakePhaser"
import { installAnimationClock } from "../support/phaserAnimationClock"
import { GraphicsQualityController } from "../../src/game/systems/Graphics/GraphicsQualityController"
import { Game } from "../../src/game/scenes/Game"
import { HolyHeal } from "../../src/game/fx/HolyHeal"
import { HolyHit } from "../../src/game/fx/HolyHit"
import { Holybolt } from "../../src/game/objects/Projectile/Holybolt"
import { HolyShield } from "../../src/game/objects/Projectile/HolyShield"
import { HolyShieldFx } from "../../src/game/fx/HolyShieldFx"
import type { Creature } from "../../src/game/creature/Creature"
import { EventBus } from "../../src/game/tools/EventBus"
vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
vi.mock("../../src/game/tools/EventBus", async () => ({ EventBus: new (await import("../support/fakePhaser")).FakeEmitter() }))
afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

function lighting(webgl: boolean, preset: "normal" | "high" | "low") {
    const scene = new FakeScene()
    const quality = new GraphicsQualityController({
        capabilities: { webgl },
        bus: new FakeEmitter(),
        lights: {
            add: (x, y, radius, color, intensity) => Object.assign(scene.lights.addLight(), { x, y, radius, color, intensity }),
            remove: (light) => scene.lights.removeLight(light),
        },
    })
    Object.assign(scene, { graphicsQuality: quality })
    quality.setPreset(preset)
    const owner = { getEnemyTeam: () => ({ minions: {} }) } as unknown as Creature
    const game = scene as unknown as Game
    const fire = () => new Holybolt(game, 40, 80, owner).fireAtAngle(0, 40, 80)
    return { scene, quality, game, fire }
}

it("keeps the flying shield and announcements alive through exhaustion and revocation", () => {
    const { scene, quality, game } = lighting(true, "normal")
    const baseline = scene.snapshot()
    const owner = { getEnemyTeam: () => ({}) } as unknown as Creature
    const fire = () => new HolyShield(game, 0, 0, owner).fireAtAngle(0, 0, 0)
    const first = fire()
    const announcements = Array.from({length: quality.lightBudget.capacity}, () => new HolyShieldFx(game, 0, 0))
    const last = fire()
    expect(first.light).toBeDefined()
    expect(last.light).toBeUndefined()
    expect(scene.snapshot().tweens).toBe(1)
    quality.setPreset("low")
    expect(scene.events.listenerCount("postupdate")).toBe(0)
    for (const fx of [first, last, ...announcements]) {
        expect(fx.active).toBe(true)
        expect(fx.light).toBeUndefined()
    }
    EventBus.emit("gamestate", "idle")
    expect(scene.snapshot()).toEqual(baseline)
    quality.dispose()
})

it.each([1, 2])("tracks a single pulsing golden light through turns at %dx", (speed) => {
    const { scene, quality, fire } = lighting(true, "high")
    scene.setGameSpeed(speed)
    const baseline = scene.snapshot()
    const postUpdates = scene.events.listenerCount("postupdate")
    const bolt = fire()
    expect([bolt.scaleX, bolt.scaleY]).toEqual([0.25, 0.25])
    const light = bolt.light
    expect(light).toMatchObject({ x: 40, y: 80, color: 0xfff176 })
    expect(light!.radius).toBeGreaterThan(0)
    expect(light!.intensity).toBeGreaterThan(0)
    const [pulse] = scene.tweens.getTweens()
    expect(pulse.config.targets).toBe(light)
    expect(pulse.config).toMatchObject({ yoyo: true, repeat: -1 })
    for (const range of [pulse.config.radius, pulse.config.intensity]) {
        expect(range.from).toBeGreaterThan(0)
        expect(range.to).toBeGreaterThan(range.from)
    }
    for (const [x, y] of [
        [100, 80],
        [100, 130],
        [65, 95],
    ]) {
        scene.frame(16)
        // Arcade publishes the sprite displacement after the scene update.
        bolt.setPosition(x, y)
        scene.events.emit("postupdate")
        expect(light).toMatchObject({ x, y })
        expect(bolt.light).toBe(light)
        expect(quality.lightBudget.inUse).toBe(1)
    }
    bolt.destroy()
    bolt.destroy()
    expect(quality.lightBudget.inUse).toBe(0)
    expect(scene.events.listenerCount("postupdate")).toBe(postUpdates)
    expect(scene.snapshot()).toEqual(baseline)
    quality.dispose()
})

it.each([
    [true, "normal"],
    [false, "high"],
    [true, "low"],
] as const)("shares the light budget: WebGL %s, %s", (webgl, preset) => {
    const { scene, quality, game, fire } = lighting(webgl, preset)
    const baseline = scene.snapshot()
    const limit = quality.lightBudget.capacity
    if (!webgl || preset === "low") expect(limit).toBe(0)
    else expect(limit).toBeGreaterThan(1)
    const heal = new HolyHeal(game, 20, 30)
    const bolts = Array.from({ length: limit + 1 }, fire)
    expect(Boolean(heal.light)).toBe(limit > 0)
    expect(bolts.filter((bolt) => bolt.light)).toHaveLength(Math.max(0, limit - 1))
    expect(bolts.every((bolt) => bolt.active)).toBe(true)
    expect(scene.snapshot()).toMatchObject({ lights: limit, tweens: limit })
    EventBus.emit("gamestate", "idle")
    expect(scene.snapshot()).toEqual(baseline)
    quality.dispose()
})

it.each([1, 2])("restarts with no pending flight or blessing resources at %dx", (speed) => {
    const owner = { getEnemyTeam: () => ({ minions: {} }) } as unknown as Creature
    const listeners = EventBus.listenerCount("gamestate")
    const random = vi.spyOn(Phaser.Math.RND, "between")
    const first = new FakeScene()
    for (const scene of [first, new FakeScene()]) {
        Object.assign(scene, { anims: first.anims })
        scene.setGameSpeed(speed)
        const baseline = scene.snapshot()
        const game = scene as unknown as Game
        const bolt = new Holybolt(game, 0, 0, owner).fireAtAngle(0, 0, 0)
        const heal = new HolyHeal(game, 0, 0)
        scene.frame(16)
        expect(bolt.active && heal.active).toBe(true)
        expect(bolt.light).toBeDefined()
        expect(scene.snapshot().colliders).toBeGreaterThan(0)
        if (scene === first) {
            bolt.destroy(true)
            heal.destroy(true)
        } else EventBus.emit("gamestate", "idle")
        expect(scene.snapshot()).toEqual(baseline)
        expect(EventBus.listenerCount("gamestate")).toBe(listeners)
    }
    expect(first.anims.createCalls).toBe(2)
    expect(random).not.toHaveBeenCalled()
})

it.each([1, 2])("completes once with scene speed %dx", (speed) => {
    const scene = new FakeScene(),
        game = scene as unknown as Game
    const initial = scene.snapshot()
    const fx = new HolyHeal(game, 40, 80)
    const sprite = fx as unknown as FakeSprite
    const anim = game.anims.get(sprite.playing!)
    expect([anim.frames.length, anim.frameRate, anim.repeat]).toEqual([11, 15, 0])
    const clock = installAnimationClock(sprite, [
        { key: anim.key, frames: anim.frames.length, frameRate: anim.frameRate, repeat: anim.repeat },
    ])
    Object.assign(game, { anims: clock.state.animationManager, children: { list: [fx] } })
    clock.state.play(anim.key)
    Game.prototype.setGameSpeed.call(game, speed)
    const duration = (1000 * anim.frames.length) / anim.frameRate / speed
    while (fx.active && clock.now < duration + 2) clock.step(1)
    expect(Math.abs(clock.now - duration)).toBeLessThanOrEqual(1)
    expect(fx.lifecycle.isReleased).toBe(true)
    expect(scene.snapshot()).toEqual(initial)
})

it.each(["animationstop", "destroy", "idle", "revoke"])("releases overlapping blessings on %s", (reason) => {
    const scene = new FakeScene()
    const quality = new GraphicsQualityController({
        capabilities: { webgl: true },
        bus: new FakeEmitter(),
        lights: { add: () => scene.lights.addLight(), remove: (l) => scene.lights.removeLight(l as never) },
    })
    Object.assign(scene, { graphicsQuality: quality })
    quality.setPreset("high")
    quality.lightBudget.setLimit(1)
    const baseline = scene.snapshot(),
        listeners = EventBus.listenerCount("gamestate")
    const rng = vi.spyOn(Math, "random")
    const gameplay = vi.spyOn(Phaser.Math.RND, "between")
    const effects = [undefined, 0.7, 0.5].map((scale) => new HolyHeal(scene as unknown as Game, 10, 20, scale))
    expect(rng).not.toHaveBeenCalled()
    expect(gameplay).not.toHaveBeenCalled()
    const resolution = scene.textures.get("holy_beam")!.customData.meta.resolution
    expect(effects.map((f) => f.scaleX * resolution)).toEqual([0.5, 0.7, 0.5])
    expect(scene.snapshot().lights).toBe(1)
    if (reason === "revoke") {
        quality.setPreset("low")
        expect(effects.every((f) => f.active && !f.light && !f.lightTween)).toBe(true)
    }
    if (reason === "idle" || reason === "revoke") EventBus.emit("gamestate", "idle")
    else for (const fx of effects) reason === "destroy" ? fx.destroy(true) : fx.emit(reason)
    expect(effects.every((f) => !f.active && f.lifecycle.isReleased)).toBe(true)
    for (const fx of effects) fx.destroy(true)
    expect(scene.snapshot()).toEqual(baseline)
    expect(EventBus.listenerCount("gamestate")).toBe(listeners)
    quality.dispose()
})
it.each(["complete", "stop", "idle", "reset", "reset before render", "destroy", "revoke", "canvas", "busy", "low"])(
    "releases contact resources: %s",
    (reason) => {
        const { scene, game, quality, fire } = lighting(reason !== "canvas", reason === "low" ? "low" : "high")
        const before = scene.snapshot()
        const listeners = EventBus.listenerCount("gamestate")
        if (reason === "busy") {
            quality.lightBudget.setLimit(2)
            fire()
            new HolyHeal(game, 20, 30)
            expect(quality.lightBudget.inUse).toBe(2)
        }
        const random = vi.spyOn(Math, "random")
        const gameplay = vi.spyOn(Phaser.Math.RND, "between")
        const hit = new HolyHit(game, 54, 90)
        expect(random).not.toHaveBeenCalled()
        expect(gameplay).not.toHaveBeenCalled()
        expect(scene.perRoundFx.children.has(hit)).toBe(true)
        expect((hit as unknown as FakeSprite).playing).toBe("rig:fx-holyhit:contact")
        expect(scene.anims.get("rig:fx-holyhit:contact").repeat).toBe(0)
        if (["busy", "canvas", "low"].includes(reason)) {
            expect(hit.light).toBeUndefined()
            expect(hit.lightTween).toBeUndefined()
        } else {
            expect(hit.light).toMatchObject({ x: 54, y: 90, color: 0xfff176 })
            expect(scene.tweens.getTweens()[0].config).toMatchObject({ repeat: 0, yoyo: false, intensity: { to: 0 } })
        }
        if (reason === "revoke") {
            quality.setPreset("low")
            expect(hit.active).toBe(true)
            expect(hit.light).toBeUndefined()
            expect(scene.snapshot().tweens).toBe(before.tweens)
        }
        if (reason === "idle" || reason === "busy") EventBus.emit("gamestate", "idle")
        else if (reason === "reset before render") {
            Object.assign(game, { roundFlow: { isEnding: true } })
            EventBus.emit("gamestate", "idle")
            expect(scene.events.listenerCount("render")).toBe(1)
            scene.perRoundFx.clear(true, true)
            expect(scene.events.listenerCount("render")).toBe(0)
        } else if (reason === "reset") scene.perRoundFx.clear(true, true)
        else if (reason === "destroy") hit.destroy()
        else hit.emit(reason === "stop" ? "animationstop" : "animationcomplete")
        expect(hit.active).toBe(false)
        expect(scene.snapshot()).toEqual(before)
        hit.destroy()
        expect(EventBus.listenerCount("gamestate")).toBe(listeners)
        quality.dispose()
    },
)
