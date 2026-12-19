import { afterEach, expect, it, vi } from "vitest"
import { EventEmitter } from "node:events"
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
import { Game } from "../../src/game/scenes/Game"
import { createCombatArena } from "../support/combatArena"
import { permissive } from "../support/phaserRuntimeStub"
import { EventBus } from "../../src/game/tools/EventBus"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { Holybolt } from "../../src/game/objects/Projectile/Holybolt"
import { HolyShield } from "../../src/game/objects/Projectile/HolyShield"
import { EdnoSpectralShield } from "../../src/game/fx/EdnoSpectralShield"
import { SmiteAura } from "../../src/game/systems/Aura/SmiteAura"
import type { Lalatina } from "../../src/game/creature/classes/Lalatina"
import type { FxSprite } from "../../src/game/fx/FxSprite"

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

function combat() {
    const arena = createCombatArena()
    const { scene, addPlayer, addEnemy } = arena
    const melo = addPlayer(CharacterRegistry.create("melo", scene, "melo"))
    const lala = addPlayer(CharacterRegistry.create("lalatina", scene, "lala") as Lalatina)
    const victim = addEnemy(MonsterRegistry.create("skeleton", scene), 43, 72)
    melo.target = victim
    victim.health = victim.maxHealth = 5000
    const created: FxSprite[] = []
    Object.assign(scene, { onHitFx: Game.prototype.onHitFx, add: permissive({ sprite: scene.add.sprite, existing: (fx: FxSprite) => created.push(fx) }) })
    const contacts = () => created.filter((f) => f.sprite === "fx-holyhit")
    const damage = vi.spyOn(victim, "takeDamage")
    return { ...arena, melo, lala, victim, contacts, damage }
}

it("spends Melo's bonus and emits HolyHit only on the original target after retargeting", () => {
    const { scene, addEnemy, victim, melo, overlaps, contacts, damage } = combat()
    const other = addEnemy(MonsterRegistry.create("skeleton", scene), 42, 70)
    const neighborDamage = vi.spyOn(other, "takeDamage")
    const roll = vi.spyOn(melo, "calculateDamage")
    const landed = vi.spyOn(melo, "onAttackLand")
    const bonus = vi.fn(() => 0)
    melo.pendingAttackBonuses.set("test", bonus)
    melo.landAttack()
    melo.target = other
    const { projectile, callback } = overlaps.find((o) => o.projectile instanceof Holybolt)!
    const mana = [melo.mana, other.mana]
    callback(projectile, other)
    expect(projectile.active).toBe(true)
    expect([melo.mana, other.mana]).toEqual(mana)
    for (const spy of [bonus, landed, roll, neighborDamage, damage]) expect(spy).not.toHaveBeenCalled()
    expect(contacts()).toHaveLength(0)
    callback(projectile, victim)
    expect(bonus).toHaveBeenCalledExactlyOnceWith(victim)
    expect(landed).toHaveBeenCalledExactlyOnceWith("holy", victim)
    expect(damage).toHaveBeenCalledOnce()
    expect(contacts()).toHaveLength(1)
    expect(contacts()[0]).toMatchObject({ x: victim.x, y: victim.y })
})

it.each([0, 1, 5000])("Melo lands once through shield %i and leaves an independent contact", (shield) => {
    const { melo, victim, contacts, damage, resolveProjectiles } = combat()
    victim.shield = shield
    const before = victim.health + shield
    const hook = vi.spyOn(melo, "onHit")
    vi.spyOn(melo, "calculateDamage").mockReturnValue({ value: 100, crit: true })
    melo.landAttack()
    expect(contacts()).toHaveLength(0)
    resolveProjectiles()
    expect(damage).toHaveBeenCalledExactlyOnceWith(100, melo, "holy", true, true, "Attack", "basic-attack")
    expect(before - victim.health - victim.shield).toBeCloseTo(damage.mock.results[0].value)
    expect(hook).toHaveBeenCalledExactlyOnceWith(victim)
    victim.setPosition(9, 3)
    expect(contacts()).toHaveLength(1)
    expect(contacts()[0]).toMatchObject({ x: 43, y: 72, active: true, target: undefined })
})

it("keeps lethal hits but excludes blocks, healing and unrelated elements", () => {
    const { victim, melo, contacts, scene, addEnemy } = combat()
    addEnemy(MonsterRegistry.create("skeleton", scene), 80, 10) // keep the round running
    victim.takeDamage(0, melo, "holy")
    scene.onHitFx("fire", 5, 6)
    melo.castAbility()
    expect(contacts()).toHaveLength(0)
    victim.health = 1
    victim.takeDamage(100, melo, "holy")
    expect(contacts()).toHaveLength(1)
    expect(contacts()[0].active).toBe(true)
})

it("renders the last Holybolt contact before resolving victory", () => {
    const { scene, melo, victim, resolveProjectiles, contacts, outcomes, flushTimers } = combat()
    const events = new EventEmitter()
    Object.assign(scene, { events })
    victim.health = 1
    vi.spyOn(melo, "calculateDamage").mockReturnValue({ value: 100, crit: false })
    melo.landAttack()
    resolveProjectiles()
    expect(scene.state).toBe("idle")
    expect(scene.roundFlow.isEnding).toBe(true)
    expect(contacts()).toHaveLength(1)
    const [hit] = contacts()
    expect(hit).toMatchObject({ active: true, x: 43, y: 72 })
    events.emit("render")
    expect(hit.active).toBe(false)
    expect(events.listenerCount("render")).toBe(0)
    flushTimers()
    expect(outcomes).toEqual(["victory"])
})

it("requires a target, then heals the wounded ally on the confirmed Guardian row", () => {
    const { lala, victim, melo, overlaps } = combat()
    Object.defineProperty(lala, "aura", { value: { placement: "back" } })
    melo.health = 1
    const heal = vi.spyOn(melo, "heal")
    lala.target = undefined
    lala.castAbility()
    expect(heal).not.toHaveBeenCalled()
    expect(overlaps.some(o => o.projectile instanceof HolyShield)).toBe(false)
    lala.target = victim
    lala.castAbility()
    expect(heal).toHaveBeenCalledOnce()
    expect(melo.health).toBeGreaterThan(1)
    expect(overlaps.some(o => o.projectile instanceof HolyShield)).toBe(true)
})

it("delivers Smite and burn once per victim even with a duplicate overlap", () => {
    const { lala, victim, overlaps, damage } = combat()
    Object.defineProperty(lala, "aura", { value: { placement: "middle" } })
    lala.target = victim
    lala.castAbility()
    const { projectile, callback } = overlaps.find(o => o.projectile instanceof HolyShield)!
    const burn = vi.spyOn(projectile as HolyShield, "burn")
    callback(projectile, victim)
    callback(projectile, victim)
    expect(burn).toHaveBeenCalledExactlyOnceWith(victim)
    expect(damage).toHaveBeenCalledOnce()
    expect(damage.mock.calls[0][3]).toBe(true)
})

it("shows each bounce and independent smite without merging coincident contacts", () => {
    const { scene, addEnemy, melo, lala, victim, contacts, damage } = combat()
    const next = addEnemy(MonsterRegistry.create("skeleton", scene), 80, 50)
    const shield = new HolyShield(scene, 5, 10, lala).fire(victim)
    shield.onHit(victim)
    shield.onHit(next)
    shield.destroy()
    const aura = new SmiteAura(lala)
    aura.applyModifier(melo)
    victim.takeDamage(10, melo, "holy", true)
    expect(damage).toHaveBeenCalledTimes(3)
    expect(damage.mock.calls.at(-1)?.slice(4)).toEqual([false, aura.name])
    expect(contacts().map((f) => [f.x, f.y])).toEqual([
        [43, 72],
        [80, 50],
        [43, 72],
        [43, 72],
    ])
})

it("distinguishes wall and spectral interception from disposal", () => {
    const { scene, melo, victim, addPlayer, overlaps, contacts, damage } = combat()
    new Holybolt(scene, 1, 2, melo).destroy()
    const wall = new Holybolt(scene, 10, 20, melo).fireAtAngle(0, 10, 20)
    Object.assign(wall.body, { transform: { x: 10, y: 20 }, prevFrame: { x: 0, y: 0 }, position: { x: 4, y: -3 } })
    wall.onHitWall()
    wall.onHitWall()
    Object.assign(scene, { projectiles: permissive({}) })
    const edno = addPlayer(CharacterRegistry.create("edno", scene, "guard"))
    const barrier = new EdnoSpectralShield(edno, 1, () => {})
    const shield = overlaps.find((o) => o.group === scene.projectiles)!
    const shot = new Holybolt(scene, 19, 27, victim).fireAtAngle(0, 19, 27)
    Object.assign(shot.body, { transform: { x: 19, y: 27 }, prevFrame: { x: 6, y: 5 }, position: { x: 4, y: 8 } })
    shield.callback(shield.projectile, shot)
    barrier.cleanup()
    expect(shot.active).toBe(false)
    expect(contacts().map((f) => [f.x, f.y])).toEqual([
        [14, 17],
        [17, 30],
    ])
    expect(damage).not.toHaveBeenCalled()
})
