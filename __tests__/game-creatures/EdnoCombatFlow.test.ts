import { EventEmitter } from "node:events"
import { afterEach, expect, it, vi } from "vitest"
const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { __esModule: true },
            {
                get: (target, key) => (key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key]),
                has: () => true,
            },
        ),
)
import { createCombatArena } from "../support/combatArena"
import { permissive } from "../support/phaserRuntimeStub"
import { Edno } from "../../src/game/creature/classes/Edno"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { EDNO_AEGIS_DURATION_MS, EDNO_DIE_FACES, ednoShieldGrant } from "../../src/game/creature/classes/EdnoAegis"
import { EventBus } from "../../src/game/tools/EventBus"

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

it("rolls Destiny only at full mana, seals it through damage and retires each grant once", () => {
    const { scene, addPlayer, addEnemy, overlaps } = createCombatArena()
    Object.assign(scene, { events: new EventEmitter(), projectiles: permissive({}), combatClock: undefined })
    const e = addPlayer(new Edno(scene, "guard"))
    const enemy = addEnemy(new Skeleton(scene, "skeleton"))
    e.target = enemy
    e.destinyRolls = 5
    const rolls = vi.spyOn(Phaser.Math, "Between").mockReturnValueOnce(1).mockReturnValueOnce(EDNO_DIE_FACES)
    for(let i=2;i<e.destinyRolls;i++)rolls.mockReturnValueOnce(1)
    const starts: number[] = []
    const start = e.startCastingAbility.bind(e)
    vi.spyOn(e, "startCastingAbility").mockImplementation(() => {
        starts.push(e.mana)
        start()
    })
    const broken = vi.fn()
    e.on("shield-broken", broken)
    const previous = e.maxHealth / 20
    e.gainShield(previous)
    const mana = e.mana
    e.manaPerSecond = (e.maxMana - mana) / 2
    e.regenMana(1000)
    expect(e.mana).toBeGreaterThan(mana)
    expect(starts).toEqual([])
    e.gainMana(e.maxMana)
    expect(starts).toEqual([e.maxMana])
    expect(rolls.mock.calls).toEqual(Array(e.destinyRolls).fill([1,EDNO_DIE_FACES]))
    expect(e.shield).toBeCloseTo(previous + ednoShieldGrant(e.maxHealth, EDNO_DIE_FACES))
    const initial = e.shield
    e.takeDamage(initial / 4, enemy, "normal")
    expect(e.shield).toBeLessThan(initial)
    expect(e.shield).toBeGreaterThan(0)
    e.takeDamage(initial, enemy, "normal")
    expect(e.shield).toBe(0)
    expect(broken).toHaveBeenCalledOnce()
    e.gainMana(e.maxMana)
    expect(e.mana).toBe(0)
    expect(e.manaLocked).toBe(true)
    const zone = overlaps.find((o) => o.group === scene.projectiles)!
    expect(zone.destroyed).toBe(false)
    scene.events.emit("update", 0, EDNO_AEGIS_DURATION_MS)
    expect(zone.destroyed).toBe(true)
    expect(e.manaLocked).toBe(false)
    rolls.mockReturnValue(1)
    e.gainMana(e.maxMana)
    expect(starts).toEqual([e.maxMana, e.maxMana])
    expect(e.shield).toBeCloseTo(ednoShieldGrant(e.maxHealth, 1))
    scene.events.emit("update", 0, EDNO_AEGIS_DURATION_MS)
    expect(e.shield).toBe(0)
    expect(broken).toHaveBeenCalledTimes(2)
    addPlayer(new Edno(scene, "survivor"))
    e.gainMana(e.maxMana)
    const last = overlaps.at(-1)!
    e.die()
    expect(last.destroyed).toBe(false)
    scene.disposeRoundResources()
    expect(last.destroyed).toBe(true)
})

it("replaces the old zone on recast and releases the replacement at scene shutdown", () => {
    const { scene, addPlayer, addEnemy, overlaps } = createCombatArena()
    Object.assign(scene, { events: new EventEmitter(), projectiles: permissive({}), combatClock: undefined })
    const guard = addPlayer(new Edno(scene, "recast"))
    guard.target = addEnemy(new Skeleton(scene, "skeleton"))
    guard.gainMana(guard.maxMana)
    const first = overlaps.at(-1)!
    guard.castAbility()
    const next = overlaps.at(-1)!
    expect(first.destroyed).toBe(true)
    expect(next.destroyed).toBe(false)
    Object.assign(scene, { sceneBindingsDisposed: false, battleTimerHud: undefined })
    scene.disposeSceneBindings()
    scene.disposeSceneBindings()
    expect(next.destroyed).toBe(true)
    expect(scene.events.listenerCount("update")).toBe(0)
})
