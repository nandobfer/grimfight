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
            { get: (o, k) => (k === "default" ? runtime : k in o ? Reflect.get(o, k) : Reflect.get(runtime, k)), has: () => true },
        ),
)
import { createCreatureScene } from "../support/creatureWorld"
import { installAnimationClock } from "../support/phaserAnimationClock"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"
import { AdventureController } from "../../src/game/systems/Adventure/AdventureController"
import { pilots, training, type Pilot } from "../../src/game/systems/Adventure/AdventureTypes"
import { Arrow } from "../../src/game/objects/Projectile/Arrow"
import { Fireball } from "../../src/game/objects/Projectile/Fireball"
import { Explosion } from "../../src/game/fx/Explosion"
import { LAHERCE_VOLLEY_ARROWS } from "../../src/game/creature/classes/LaherceVolley"
import { EventBus } from "../../src/game/tools/EventBus"

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

function setup(name: Pilot) {
    const { scene, anims } = createCreatureScene({ state: "fighting" })
    const hero = CharacterRegistry.create(name, scene, "hero"),
        enemy = MonsterRegistry.create("skeleton", scene)
    hero.levelUpTo(training.level)
    hero.refreshStats()
    enemy.refreshStats()
    hero.setPosition(100, 100)
    enemy.setPosition(140, 100)
    Object.assign(enemy, { visible: true, active: true })
    Object.assign(scene, {
        playerTeam: { contains: () => true, minions: {}, damageChart: { plotHealing: vi.fn() } },
        enemyTeam: { getChildren: () => [enemy], minions: {} },
    })
    enemy.team = scene.enemyTeam
    const effects: unknown[] = []
    scene.add.existing = vi.fn((obj) => {
        effects.push(obj)
        return scene.add
    })
    const e = new AdventureEncounter("a", "p")
    const walls: { x: number; y: number; width: number; height: number }[] = []
    const ctrl = new AdventureController(hero, e, walls)
    hero.control = ctrl
    const move = vi.spyOn(hero, "moveToTarget")
    let sequence = 0
    const tick = (aimX = 1, aimY = 0) => {
        e.submit({ encounterId: "a", playerId: "p", sequence: ++sequence, aimX, aimY, moveX: -1, moveY: 0 })
        ctrl.prepare({ x: 0, y: 0, width: 600, height: 600 }, name)
        hero.update(sequence, 0)
        expect(move).not.toHaveBeenCalled()
    }
    const attack = vi.spyOn(hero, "onAnimationFrame").mockImplementation(() => {})
    const hit = () => attack.mock.calls[0][2]()
    return { hero, enemy, walls, tick, hit, attack, e, effects, anims, scene }
}
it.each(pilots)("%s keeps impact and completion time on the Phaser clock while turning", (name) => {
    function timeline(turn: boolean) {
        const { hero, anims, attack, tick } = setup(name)
        attack.mockRestore()
        const clock = installAnimationClock(
            hero,
            [...anims.animations.values()].map((a) => ({ key: a.key, frames: a.frames.length })),
        )
        const impacts: number[] = []
        vi.spyOn(hero, "landAttack").mockImplementation(() => {
            impacts.push(clock.now)
        })
        tick()
        const step = 1000 / 60
        while (hero.attacking && clock.now < 10000) {
            clock.step(step)
            if (turn && hero.attacking) {
                tick(0, 1)
                expect(clock.state.currentAnim?.key).toMatch(/-down$/)
                tick(1, 0)
            }
        }
        expect(hero.attacking).toBe(false)
        expect(impacts).toHaveLength(1)
        return { impacts, end: clock.now }
    }
    expect(timeline(true)).toEqual(timeline(false))
})
it.each(["laherce", "megumin"] as const)("%s discards the shot before damage when cover interrupts its path", (name) => {
    const { enemy, tick, hit, effects, walls } = setup(name)
    tick()
    hit()
    const shot = effects.find((f) => f instanceof Arrow || f instanceof Fireball) as Arrow | Fireball
    const wall = vi.spyOn(shot, "onHitWall"),
        hitEnemy = vi.spyOn(shot, "onHit")
    walls.push({ x: 120, y: 95, width: 2, height: 10 })
    Reflect.get(shot, "handleOverlap").call(shot, enemy)
    expect(wall).toHaveBeenCalledOnce()
    expect(hitEnemy).not.toHaveBeenCalled()
})
it.each(["laherce", "megumin"] as const)("%s sweeps a skipped wall on worldstep and releases its listener", (name) => {
    const { scene, tick, hit, effects, walls } = setup(name)
    const world = new runtime.Events.EventEmitter()
    Object.defineProperty(scene, "usesBoard", { value: false })
    Object.assign(scene, { physics: Object.assign(scene.physics, { world }) })
    tick()
    hit()
    const shot = effects.find((f) => f instanceof Arrow || f instanceof Fireball) as Arrow | Fireball
    const wall = vi.spyOn(shot, "onHitWall")
    walls.push({ x: 120, y: 95, width: 2, height: 10 })
    Object.assign(shot.body, { prevFrame: { x: 100, y: 100 }, position: { x: 140, y: 100 } })
    expect(world.listenerCount("worldstep")).toBe(1)
    expect([shot.active, shot.x, shot.y, shot.startX, shot.startY]).toEqual([true, 100, 100, 100, 100])
    world.emit("worldstep")
    expect(wall).toHaveBeenCalledOnce()
    shot.destroy()
    expect(world.listenerCount("worldstep")).toBe(0)
})
it("explosion skips primary and covered enemies; an exposed victim can be hit once", () => {
    const { scene, hero, enemy, walls } = setup("megumin")
    const other = MonsterRegistry.create("skeleton", scene)
    other.setPosition(175, 100)
    const primary = vi.spyOn(enemy, "takeDamage"),
        secondary = vi.spyOn(other, "takeDamage").mockReturnValue(0)
    Object.assign(enemy, { team: {} })
    const overlap = vi.fn()
    Object.assign(scene, { physics: { add: { existing: vi.fn(), overlap } } })
    new Explosion(hero, enemy, hero.abilityPower)
    const callback = overlap.mock.calls[0][2]
    callback(null, enemy)
    expect(primary).not.toHaveBeenCalled()
    walls.push({ x: 150, y: 90, width: 5, height: 20 })
    callback(null, other)
    expect(secondary).not.toHaveBeenCalled()
    walls.length = 0
    callback(null, other)
    callback(null, other)
    expect(secondary).toHaveBeenCalledOnce()
})
it.each(pilots)("%s attacks while retreating, keeps one action when turning and lands once", (name) => {
    const { hero, tick, hit, attack, effects } = setup(name)
    const velocity = vi.spyOn(hero, "setVelocity"),
        land = vi.spyOn(hero, "landAttack")
    if (name === "maximus") vi.spyOn(hero, "onAttackLand").mockImplementation(() => {})
    tick()
    expect(hero.attacking).toBe(true)
    expect(velocity.mock.calls.at(-1)?.[0]).toBeLessThan(0)
    tick(0, -1)
    expect(hero.facing).toBe("up")
    tick()
    hit()
    tick(0, 1)
    hit()
    expect(attack).toHaveBeenCalledOnce()
    expect(land).toHaveBeenCalledOnce()
    if (name !== "maximus") expect(effects.filter((f) => f instanceof (name === "laherce" ? Arrow : Fireball))).toHaveLength(1)
})
it.each(["dead", "wall", "hidden", "range", "turn", "freeze", "lock", "end"])("rejects stale impact: %s", (reason) => {
    const { hero, enemy, tick, hit, walls, e } = setup("laherce")
    const land = vi.spyOn(hero, "landAttack")
    tick()
    if (reason === "dead") enemy.health = 0
    if (reason === "wall") walls.push({ x: 110, y: 90, width: 10, height: 20 })
    if (reason === "hidden") enemy.visible = false
    if (reason === "range") enemy.x = hero.x + hero.calculateAttackRange() + 1
    if (reason === "turn") tick(-1)
    if (reason === "freeze") hero.frozen = true
    if (reason === "lock") hero.attackLocked = true
    if (reason === "end") e.finish(true)
    hit()
    expect(land).not.toHaveBeenCalled()
})
it.each(["laherce", "megumin"] as const)("%s holds full mana and casts the registered ability after reacquisition", (name) => {
    const { hero, enemy, tick, effects } = setup(name)
    if (name === "megumin") expect(hero.mana).toBeGreaterThan(0)
    vi.spyOn(enemy, "takeDamage").mockReturnValue(0)
    tick(0)
    hero.gainMana(hero.maxMana)
    expect(hero.mana).toBe(hero.maxMana)
    hero.frozen = true
    tick()
    expect(hero.mana).toBe(hero.maxMana)
    hero.frozen = false
    tick()
    expect(hero.mana).toBe(0)
    if (name === "laherce") expect(effects.filter((f) => f instanceof Arrow)).toHaveLength(LAHERCE_VOLLEY_ARROWS)
    else expect(effects.filter((f) => f instanceof Explosion)).toHaveLength(1)
})
it("Maximus raises his shield with no target and respects the resource lock", () => {
    const { hero, tick } = setup("maximus")
    tick(0)
    hero.gainMana(hero.maxMana)
    expect(hero.shield).toBeGreaterThan(0)
    hero.gainMana(hero.maxMana)
    expect(hero.mana).toBe(0)
    hero.emit("shield-broken")
    expect(hero.manaLocked).toBe(false)
})
it("can aim while rooted and can move while disarmed", () => {
    const { hero, tick, attack } = setup("laherce")
    const velocity = vi.spyOn(hero, "setVelocity")
    hero.attackLocked = true
    tick()
    expect(velocity.mock.calls.at(-1)?.[0]).toBeLessThan(0)
    expect(attack).not.toHaveBeenCalled()
    hero.attackLocked = false
    hero.moveLocked = true
    tick()
    expect(Math.abs(velocity.mock.calls.at(-1)?.[0] ?? NaN)).toBe(0)
    expect(attack).toHaveBeenCalledOnce()
})

it("does not transfer a wind-up to the replacement target and rejects obsolete callbacks", () => {
    const { hero, tick, hit, enemy, scene } = setup("maximus")
    const replacement = MonsterRegistry.create("skeleton", scene)
    replacement.refreshStats()
    replacement.setPosition(130, 100)
    const landed: string[] = []
    vi.spyOn(hero, "landAttack").mockImplementation(() => {
        landed.push(hero.target!.id)
    })
    tick()
    hero.target = replacement
    hit()
    expect(landed).toEqual([enemy.id])
    expect(hero.target).toBe(replacement)
    const old = hero.control!.beginAttack(enemy)
    const next = hero.control!.beginAttack(replacement)
    old()
    next()
    next()
    expect(landed).toEqual([enemy.id, replacement.id])
})
