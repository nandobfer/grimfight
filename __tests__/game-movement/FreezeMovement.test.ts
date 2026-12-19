import "../support/skeletonRuntime"
import "../../src/game/scenes/Game"
import { expect, it, vi } from "vitest"
import { createCombatArena } from "../support/combatArena"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { Freeze } from "../../src/game/objects/StatusEffect/Freeze"

it("stops walking, dash and pounce at the current position, then computes a fresh heading", () => {
    const arena = createCombatArena()
    const unit = arena.addEnemy(MonsterRegistry.create("skeleton_assassin", arena.scene), 50, 30)
    const hero = arena.addPlayer(CharacterRegistry.create("freud", arena.scene, "f"), 400, 30)
    unit.target = hero
    unit.body.moves = true
    unit.moveToTarget()
    expect(unit.body.velocity.x).toBeGreaterThan(0)
    const hit = vi.fn()
    unit.dashTo(140, 30, hit)
    unit.pounceToTarget(hero, hit)
    const moves = arena.tweens.filter(t => t.config.targets === unit && "x" in t.config)
    expect(moves).toHaveLength(2)
    const freeze = new Freeze(unit, hero, 100)
    freeze.start()
    expect(unit.body.velocity.x).toBe(0)
    expect(unit.body.moves).toBe(false)
    unit.teleportTo(330, 20)
    for (let i = 0; i < 3; i++) unit.update(i, 10)
    expect([unit.x, unit.y]).toEqual([50, 30])
    freeze.cancel()
    for (const move of moves) {
        expect(move.stopped).toBe(true)
        if (typeof move.config.onComplete === "function") move.config.onComplete()
    }
    expect(hit).not.toHaveBeenCalled()
    expect(unit.body.moves).toBe(true)
    hero.teleportTo(50, 400)
    unit.moveToTarget()
    expect(unit.body.velocity.y).toBeGreaterThan(0)
})
