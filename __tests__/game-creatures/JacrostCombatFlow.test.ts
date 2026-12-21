import "../support/skeletonRuntime"
import "../../src/game/scenes/Game"
import { EventEmitter } from "node:events"
import { afterEach, expect, it, vi } from "vitest"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import type { Jacrost } from "../../src/game/creature/classes/Jacrost"
import { AdventureController } from "../../src/game/systems/Adventure/AdventureController"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { EventBus } from "../../src/game/tools/EventBus"
import { createCombatArena } from "../support/combatArena"
import { permissive } from "../support/phaserRuntimeStub"
import Phaser from "phaser"

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

function setup(adventure = false, saved?: Jacrost["storm"]) {
    const { scene, addEnemy, addPlayer } = createCombatArena()
    const hero = addPlayer(CharacterRegistry.create("jacrost", scene, "jac"))
    const enemy = addEnemy(MonsterRegistry.create("armored_skeleton", scene))
    const sprites: Phaser.Physics.Arcade.Sprite[] = []
    Object.assign(scene, {
        events: new EventEmitter(),
        add: permissive({
            sprite(x: number, y: number, key: string) {
                const sprite = new Phaser.Physics.Arcade.Sprite(scene, x, y, key)
                sprites.push(sprite)
                return sprite
            },
        }),
    })
    Object.defineProperty(scene, "arena", { value: { x: 384, y: 384, width: 768, height: 768 } })
    type Counter = { onUpdate(t: { getValue(): number }): void; onStop(): void; onComplete(): void }
    let counter!: Counter
    const stop = vi.fn(() => counter.onStop())
    const remove = vi.fn()
    Object.assign(scene.tweens, {
        addCounter: (c: Counter) => {
            counter = c
            return { stop, remove }
        },
    })
    if (adventure) hero.control = new AdventureController(hero, new AdventureEncounter("a", "b"), [])
    if (saved) (hero as Jacrost).resumeStorm(saved)
    else hero.castAbility()
    return {
        scene,
        hero,
        enemy,
        sprites,
        stop,
        remove,
        advance: (p: number) => counter.onUpdate({ getValue: () => p }),
        end: () => counter.onComplete(),
    }
}

it.each([0.25, 0.75])("resumes the adventure storm at %s without repeating the impact", (progress) => {
    const first = setup(true)
    first.advance(progress)
    const saved = JSON.parse(JSON.stringify((first.hero as Jacrost).storm))
    const shield = first.hero.shield
    first.end()
    const next = setup(true, saved)
    next.hero.shield = shield
    const gain = vi.spyOn(next.hero, "gainShield")
    next.advance(0)
    expect((next.hero as Jacrost).storm).toEqual(saved)
    next.advance(1)
    next.end()
    expect(next.hero.shield).toBeGreaterThan(0)
    expect(gain).toHaveBeenCalledTimes(shield ? 0 : 1)
    expect(next.hero.casting || next.hero.moveLocked).toBe(false)
})

it.each([0.5, 0.79])("applies once on crossing the midpoint at %s, including late summons", (p) => {
    const { scene, hero, enemy, advance, end, sprites } = setup()
    const gain = vi.spyOn(hero, "gainShield")
    advance(0.499)
    expect(gain).not.toHaveBeenCalled()
    expect(enemy.frozen).toBe(false)
    const summon = MonsterRegistry.create("armored_skeleton", scene)
    scene.enemyTeam.minions.add(summon)
    const inactive = MonsterRegistry.create("armored_skeleton", scene)
    scene.enemyTeam.minions.add(inactive)
    inactive.setActive(false)
    advance(p)
    advance(1)
    end()
    expect(gain).toHaveBeenCalledOnce()
    expect(hero.shield).toBeGreaterThan(0)
    expect(enemy.frozen && summon.frozen).toBe(true)
    expect(inactive.frozen).toBe(false)
    expect(hero.casting || hero.moveLocked).toBe(false)
    expect(sprites.length).toBeGreaterThan(0)
    expect(sprites.every((s) => !s.active)).toBe(true)
})

it.each(["gamestate", "died", "destroy", "shutdown", "stop", "clear", "frozen"])("cancels before impact on %s even with a stale frame", (reason) => {
    const { scene, hero, enemy, advance, stop, remove, sprites } = setup()
    advance(0.2)
    if (reason === "stop") stop()
    else if (reason === "frozen") hero.frozen = true
    else if (reason === "clear") sprites[0].destroy()
    else if (reason === "gamestate" || reason === "shutdown") scene.events.emit(reason)
    else hero.emit(reason)
    advance(1)
    expect(remove).toHaveBeenCalledOnce()
    expect(enemy.frozen || hero.casting || hero.moveLocked).toBe(false)
    expect(hero.shield).toBe(0)
    expect(sprites.every((s) => !s.active)).toBe(true)
    expect(scene.events.listenerCount("gamestate")).toBe(0)
    expect(scene.events.listenerCount("shutdown")).toBe(0)
})

it("leaves the existing shield and freeze alive after interruption following impact", () => {
    const { hero, enemy, advance, sprites } = setup()
    advance(0.5)
    const granted = hero.shield
    hero.emit("died")
    advance(0.85)
    expect(granted).toBeGreaterThan(0)
    expect(hero.shield).toBe(granted)
    expect(enemy.frozen).toBe(true)
    expect(hero.casting || hero.moveLocked).toBe(false)
    expect(sprites.every((s) => !s.active)).toBe(true)
})
