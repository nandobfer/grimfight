import { afterEach, expect, it, vi } from "vitest"
import { FakeEmitter, FakeGroup, FakeScene, FakeSprite } from "../support/fakePhaser"
import * as graphics from "../../src/game/systems/Graphics/SceneGraphics"

vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
const { EventBus } = await import("../../src/game/tools/EventBus")
const { FrostStrike } = await import("../../src/game/fx/FrostStrike")
const { IceSpike } = await import("../../src/game/fx/IceSpike")

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

function setup(scale = 1.4) {
    const scene = new FakeScene(),
        baseline = scene.snapshot()
    const team = Object.assign(new FakeGroup(), { minions: new FakeGroup() })
    const target = Object.assign(new FakeEmitter(), {
        scene,
        team,
        x: 10,
        y: 50,
        displayWidth: 80,
        displayHeight: 60,
        scaleX: 1,
        scaleY: 1,
        active: true,
        takeDamage: vi.fn(),
    })
    const caster = { calculateDamage: (value: number) => ({ value, crit: false }) }
    const fx = new FrostStrike(caster as never, target as never, 19, scale)
    const tick = (delta: number) => {
        scene.frame(delta)
        fx.preUpdate(0, delta)
    }
    return { fx, scene, baseline, target, team, tick }
}

it.each(["animationstop", "idle", "shutdown"])("releases both effects and the wide strike rim on %s", (mode) => {
    const { fx, scene, baseline, target, team } = setup()
    const spike = new IceSpike(scene as never, target as never)
    const rim = [...scene.displayList].find((obj): obj is FakeSprite => obj instanceof FakeSprite && obj.texture === "fx-froststrike-rim")
    expect(rim?.active).toBe(true)
    if (mode === "idle") EventBus.emit("gamestate", "idle")
    else
        for (const effect of [fx, spike]) {
            if (mode === "shutdown") effect.destroy(true)
            else effect.emit(mode)
        }
    expect([fx.active, spike.active]).toEqual([false, false])
    expect(rim?.active).toBe(false)
    scene.frame(5000)
    expect(rim?.active).toBe(false)
    scene.world.overlap(team, target)
    expect(target.takeDamage).not.toHaveBeenCalled()
    expect(scene.snapshot()).toEqual(baseline)
    fx.destroy()
    spike.destroy()
    expect(scene.snapshot()).toEqual(baseline)
})

it.each([true, false])("preserves the last physics step when art ends early: %s", (early) => {
    const { fx, scene, tick, baseline, target, team } = setup(0.5)
    if (early) fx.emit("animationcomplete")
    for (let i = 0; i < 29; i++) tick(1000 / 60)
    tick(0)
    scene.setGameSpeed(2)
    for (let i = 0; i < 15; i++) tick(1000 / 60)
    expect(scene.snapshot().colliders).toBe(2)
    expect(fx.visible).toBe(true)
    scene.world.overlap(team.minions, target)
    expect(target.takeDamage).toHaveBeenCalledOnce()
    tick(1000 / 60)
    expect(scene.snapshot().colliders).toBe(0)
    expect(fx.active).toBe(!early)
    if (!early) fx.emit("animationcomplete")
    expect(scene.snapshot()).toEqual(baseline)
})

it("drops a revoked light and tween while overlaps stay active", () => {
    const acquire = vi.spyOn(graphics, "acquireDynamicLight")
    const { fx, scene, baseline } = setup()
    expect(fx.light).toBeDefined()
    scene.lights.removeLight(fx.light as never)
    acquire.mock.calls[0][6]!()
    expect(fx.light).toBeUndefined()
    expect(scene.snapshot()).toEqual({ ...baseline, colliders: 2 })
    fx.destroy()
    expect(scene.snapshot()).toEqual(baseline)
})

it.each([
    [1000 / 60, 59],
    [20, 50],
    [1000 / 30, 29],
    [1000 / 15, 14],
])("matches legacy ticks at %d ms per step", (delta, last) => {
    const { tick, scene, fx } = setup()
    for (let i = 0; i < last; i++) tick(delta)
    expect(scene.snapshot().colliders).toBe(2)
    tick(delta)
    expect(scene.snapshot().colliders).toBe(0)
    fx.emit("animationcomplete")
})
