import { it, expect, vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { __esModule: true },
            { get: (o, k) => (k === "default" ? runtime : k in o ? Reflect.get(o, k) : Reflect.get(runtime, k)), has: () => true },
        ),
)
import { AdventureA10Events } from "../../src/game/systems/Adventure/Multiplayer/AdventureA10Events"
import { AdventureCombatEvents } from "../../src/game/systems/Adventure/Multiplayer/AdventureCombatEvents"
import { createCreatureScene } from "../support/creatureWorld"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"

it("o convidado aplica resultados em ordem uma única vez e nunca rola Destiny", () => {
    const { scene } = createCreatureScene({ state: "fighting", events: new Phaser.Events.EventEmitter() })
    const u = CharacterRegistry.create("rodolfo", scene, "p")
    const roll = vi.spyOn(u, "rollDestiny"),
        show = vi.fn()
    scene.events.on("adventure-result", show)
    const remote = new AdventureCombatEvents(scene, { host: false } as never, [u], new Map(), vi.fn())
    for (const seq of [1, 1, 3, 2]) remote.receive({ action: "result", index: 0, seq, outcome: { kind: "fate", roll: seq } })
    expect(show.mock.calls.map(([, o]) => o.roll)).toEqual([1, 3])
    expect(roll).not.toHaveBeenCalled()
})

it("o quadro completo recria e remove a invocação pela identidade do andar", () => {
    const { scene } = createCreatureScene({ state: "fighting" })
    const owner = CharacterRegistry.create("zairon", scene, "p")
    const make = () => ({
        setPosition: vi.fn().mockReturnThis(),
        setFrame: vi.fn().mockReturnThis(),
        setScale: vi.fn().mockReturnThis(),
        setDepth: vi.fn().mockReturnThis(),
        setAlpha: vi.fn().mockReturnThis(),
        setTint: vi.fn(),
        setOrigin: vi.fn().mockReturnThis(),
        destroy: vi.fn(),
    })
    const sprite = vi.fn(make),
        bar = vi.fn(make)
    Object.assign(scene, { textures: { exists: () => true, get: () => ({ has: () => true }) }, add: { sprite, rectangle: bar } })
    const peer = new AdventureA10Events(scene, [owner])
    const m = {
        id: "summon:7",
        name: "skeleton",
        owner: 0,
        target: -1,
        texture: "skeleton",
        frame: "idle",
        x: 20,
        y: 30,
        scale: 1,
        depth: 1,
        alpha: 1,
        hp: 50,
        max: 100,
        mana: 0,
    }
    const frame = { minions: [m], beams: [], chains: [] }
    peer.apply(frame)
    peer.apply({ ...frame, minions: [{ ...m, hp: 20 }] })
    expect(sprite).toHaveBeenCalledOnce()
    expect(peer.minions.get(m.id)?.unit.hp).toBe(20)
    peer.apply({ ...frame, minions: [{ ...m, owner: 99 }] })
    expect(sprite.mock.results[0].value.destroy).toHaveBeenCalledOnce()
    expect(bar.mock.results[0].value.destroy).toHaveBeenCalledOnce()
    peer.apply(frame)
    expect(sprite).toHaveBeenCalledTimes(2)
    peer.dispose()
    expect(peer.minions.size).toBe(0)
})
