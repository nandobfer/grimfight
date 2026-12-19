import { afterEach, expect, it, vi } from "vitest"
import type { Creature } from "../../src/game/creature/Creature"
import { ConditionLedger } from "../../src/game/objects/StatusEffect/ConditionLedger"
import { FakeEmitter, FakeGroup, FakeScene } from "../support/fakePhaser"
vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
const { Freeze } = await import("../../src/game/objects/StatusEffect/Freeze")
const { EventBus } = await import("../../src/game/tools/EventBus")
const { IceSpike } = await import("../../src/game/fx/IceSpike")
const { IceShard } = await import("../../src/game/objects/Projectile/IceShard")
const { ColdHit } = await import("../../src/game/fx/ColdHit")

afterEach(() => {
    EventBus.emit("gamestate", "idle")
})

it("keeps IceSpike on its independent one-shot alongside the looping projectile", () => {
    const scene = new FakeScene()
    const team = Object.assign(new FakeGroup(), { minions: new FakeGroup() })
    const owner = {
        getEnemyTeam: () => team,
        x: 30,
        y: 40,
        displayWidth: 64,
        displayHeight: 64,
        scaleX: 1,
        scaleY: 1,
    } as unknown as Creature
    const baseline = scene.snapshot()
    const shard = new IceShard(scene as never, 30, 40, owner)
    const spike = new IceSpike(scene as never, owner)
    expect(scene.anims.get("rig:fx-icespike:eruption").repeat).toBe(0)
    expect(scene.anims.get("rig:fx-iceshard:flight").repeat).toBe(-1)
    spike.emit("animationcomplete")
    shard.destroy()
    expect(scene.snapshot()).toEqual(baseline)
})

it.each(["animationcomplete", "animationstop"])("cold impacts release their light and sprite on %s", (event) => {
    const scene = new FakeScene()
    const baseline = scene.snapshot()
    const impact = new ColdHit(scene as never, 230, 180)
    expect(impact.playing).toBe("rig:fx-coldhit:contact")
    impact.emit(event)
    expect(impact.active).toBe(false)
    expect(scene.snapshot()).toEqual(baseline)
})

it.each(["died", "destroy", "expire", "cancel"])("shares the forming prison until final release: %s", (end) => {
    const scene = new FakeScene()
    const { events } = scene
    const baseline = scene.snapshot()
    const target = Object.assign(new FakeEmitter(), {
        scene,
        x: 120,
        y: 210,
        active: true,
        scaleX: 1,
        scaleY: 1,
        depth: 4,
        frozen: false,
        conditions: new ConditionLedger(),
        statusEffects: new Set(),
    }) as unknown as Creature
    const a = new Freeze(target, target, 100),
        b = new Freeze(target, target, 300)
    a.start()
    const shell = a.fxSprite!
    expect(shell).toBeDefined()
    shell.emit("animationcomplete")
    b.start()
    expect(b.fxSprite).toBe(shell)
    expect(events.listenerCount("postupdate")).toBe(1)
    a.update(101)
    expect(target.frozen).toBe(true)
    expect(shell.active).toBe(true)
    Object.assign(target, { x: 240, y: 290, depth: 342, displayWidth: 192 })
    const width = shell.scaleX
    events.emit("postupdate")
    expect([shell.x, shell.y, shell.depth, shell.scaleX]).toEqual([240, 275, 344, width])
    target.scaleX = target.scaleY = 0.5
    events.emit("postupdate")
    expect(shell.scaleX).toBeCloseTo(width / 2)
    expect(target.y - shell.y).toBeCloseTo((290 - 275) / 2)
    target.scaleX = target.scaleY = 1.4
    events.emit("postupdate")
    expect(shell.scaleX).toBeGreaterThan(width)
    if (end === "expire") b.update(301)
    else if (end === "cancel") b.expire()
    else target.emit(end, target)
    expect(target.frozen).toBe(false)
    expect(shell.active).toBe(false)
    expect(events.listenerCount("postupdate")).toBe(0)
    expect(scene.snapshot()).toEqual(baseline)
})
