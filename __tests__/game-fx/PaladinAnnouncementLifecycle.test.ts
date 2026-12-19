import { expect, it, vi } from "vitest"
import { FakeScene } from "../support/fakePhaser"
import type { Game } from "../../src/game/scenes/Game"
import { HolyShieldFx } from "../../src/game/fx/HolyShieldFx"
import { HolyCrossFx } from "../../src/game/fx/HolyCrossFx"
import { HolySwordsFx } from "../../src/game/fx/HolySwordsFx"
import { EventBus } from "../../src/game/tools/EventBus"
import type { Lalatina } from "../../src/game/creature/classes/Lalatina"
import type { PaladinAura } from "../../src/game/systems/Aura/PaladinAura"
import { PaladinAuraController } from "../../src/game/systems/Aura/PaladinAuraController"
import { ProtectionAura } from "../../src/game/systems/Aura/ProtectionAura"
import { SmiteAura } from "../../src/game/systems/Aura/SmiteAura"
vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
vi.mock("../../src/game/tools/RNG", () => ({ RNG: { uuid: () => crypto.randomUUID() } }))
vi.mock("../../src/game/tools/EventBus", async () => ({ EventBus: new (await import("../support/fakePhaser")).FakeEmitter() }))

it("releases visible Protection announcements before scheduling Smite on the new confirmed cells", () => {
    const scene = new FakeScene()
    scene.state = "idle"
    const baseline = scene.snapshot()
    const unit = (boardX: number) =>
        ({ scene, boardX, boardY: 400, x: 10, y: 20, active: true, refreshStats: vi.fn() }) as unknown as Lalatina
    const caster = unit(380)
    const ally = unit(450)
    const members = () => [caster, ally]
    const auras = new Set<PaladinAura>()
    const controller = new PaladinAuraController<PaladinAura, Lalatina>({
        self: caster,
        getTeam: () => ({
            members,
            allMembers: members,
            refreshAllStats: vi.fn(),
            hasAura: (aura) => auras.has(aura),
            addAura: (aura) => auras.add(aura),
            removeAura: (aura) => auras.delete(aura),
        }),
        getConfirmedPlacement: () => (caster.boardY === 400 ? "front" : "middle"),
        getGameState: () => "idle",
        canRefreshAllies: () => true,
        createAura: (placement) => (placement === "front" ? new ProtectionAura(caster) : new SmiteAura(caster)),
        schedule: (task) => {
            const timer = scene.time.delayedCall(0, task)
            return { cancel: () => timer.remove(false) }
        },
    })
    controller.sync()
    scene.frame(16)
    const old = scene.perRoundFx.getChildren() as HolyShieldFx[]
    expect(old).toHaveLength(2)
    expect(old.map((f) => [f.x, f.y])).toEqual([
        [412, 336],
        [482, 336],
    ])
    for (const fx of old) {
        expect(fx).toBeInstanceOf(HolyShieldFx)
        expect(fx.active).toBe(true)
        expect(scene.lights.active).toContain(fx.light)
    }
    caster.boardY = 466
    controller.sync()
    expect(scene.perRoundFx.children.size).toBe(0)
    expect(scene.lights.active.size).toBe(0)
    for (const fx of old) {
        expect(fx.active).toBe(false)
        expect(fx.lifecycle.isReleased).toBe(true)
    }
    scene.frame(16)
    const current = scene.perRoundFx.getChildren() as HolySwordsFx[]
    expect(current.map((f) => [f.x, f.y])).toEqual([
        [412, 402],
        [482, 336],
    ])
    expect(scene.lights.active.size).toBe(2)
    for (const fx of current) {
        expect(fx).toBeInstanceOf(HolySwordsFx)
        expect(fx.active).toBe(true)
        expect(scene.lights.active).toContain(fx.light)
    }
    controller.release(false)
    expect(scene.snapshot()).toEqual(baseline)
})

it.each(["animationcomplete", "animationstop", "idle", "floor", "destroy", "timeout"])(
    "releases the three announcements on %s",
    (reason) => {
        const scene = new FakeScene(),
            initial = scene.snapshot()
        const listeners = EventBus.listenerCount("gamestate")
        const effects = [HolyShieldFx, HolySwordsFx, HolyCrossFx].map((Fx) => new Fx(scene as unknown as Game, 45, 80).setMaxLifetime(2000))
        expect(scene.perRoundFx.children.size).toBe(3)
        if (reason === "idle") EventBus.emit("gamestate", "idle")
        else if (reason === "floor") scene.perRoundFx.clear(true, true)
        else if (reason === "timeout") scene.frame(2100)
        else for (const fx of effects) reason === "destroy" ? fx.destroy() : fx.emit(reason)
        for (const fx of effects) expect(fx.lifecycle.isReleased).toBe(true)
        expect(scene.snapshot()).toEqual(initial)
        expect(EventBus.listenerCount("gamestate")).toBe(listeners)
    },
)
