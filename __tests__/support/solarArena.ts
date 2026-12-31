import "./natureArena"
import { EventEmitter } from "node:events"
import { vi } from "vitest"
import { createCombatArena } from "./combatArena"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import type { Uriel } from "../../src/game/creature/classes/Uriel"
import { CombatClock } from "../../src/game/systems/CombatClock"

export function solarArena() {
    const arena = createCombatArena(),
        { scene } = arena
    const events = new EventEmitter(),
        clock = new CombatClock(),
        emit = vi.fn()
    const sprites: Phaser.GameObjects.Sprite[] = []
    Object.assign(scene, { events, combatClock: clock, audioDirector: undefined, perRoundFx: { add: vi.fn() } })
    Object.assign(scene.grid, {
        cellW: 60,
        cellH: 40,
        cols: 8,
        rows: 8,
        worldToCell: (x: number, y: number) => ({ col: Math.round(x / 60), row: Math.round(y / 40) }),
        cellToCenter: (col: number, row: number) => ({ x: col * 60, y: row * 40 }),
    })
    const hero = arena.addPlayer(CharacterRegistry.create("uriel", scene, "solar") as Uriel, 120, 120)
    const enemy = (x = 240, y = 120) => {
        const e = arena.addEnemy(MonsterRegistry.create("skeleton", scene), x, y)
        e.health = e.maxHealth = 100000
        return e
    }
    const victim = enemy()
    hero.target = victim
    const damage = vi.spyOn(victim, "takeDamage")
    const create = scene.add.sprite.bind(scene.add)
    vi.spyOn(scene.add, "sprite").mockImplementation((...args) => {
        const sprite = create(...args)
        Object.assign(sprite, { texture: { key: args[2] } })
        sprites.push(sprite)
        return sprite
    })
    const tick = (ms: number) => {
        clock.advance(ms)
        events.emit("update", clock.nowMs, ms)
        events.emit("postupdate", clock.nowMs, ms)
    }
    const fill = () => hero.regenMana((1000 * (hero.maxMana - hero.mana)) / hero.manaPerSecond)
    const audio = () => Object.assign(scene, { audioDirector: { emit, sees: () => true } })
    hero.selfUpdate(0)
    return { ...arena, hero, enemy, victim, events, tick, clock, fill, damage, emit, audio, sprites }
}
