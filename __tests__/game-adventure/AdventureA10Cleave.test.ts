import "../support/skeletonRuntime"
import "../../src/game/scenes/Game"
import { expect, it, vi } from "vitest"
import { createCombatArena } from "../support/combatArena"
import { Helyna } from "../../src/game/creature/classes/Helyna"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { AdventureController } from "../../src/game/systems/Adventure/AdventureController"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"
import { pendingCombat, resumeCombat } from "../../src/game/systems/Adventure/Expedition/AdventurePendingCombat"
import { FANDRAL_FLAME_SLASH_IMPACT_PROGRESS as threshold } from "../../src/game/creature/classes/FandralFlameSlash"

vi.mock("../../src/game/fx/BearCleaveFx", () => ({
    BearCleaveFx: class {
        sprite = new Phaser.Events.EventEmitter()
        sample() {}
    },
}))

it.each([-1, 1])("retoma a clivagem junto ao impacto (lado %i) e só acerta uma vez", (side) => {
    const { scene, addPlayer, addEnemy } = createCombatArena()
    const hero = addPlayer(new Helyna(scene, "h"), 40, 40) as Helyna
    const enemy = addEnemy(MonsterRegistry.create("zombie", scene), 75, 40)
    Object.assign(enemy.body!, { x: enemy.x - 16, y: enemy.y - 16 })
    hero.control = new AdventureController(hero, new AdventureEncounter("a", "b"), [])
    type Counter = { duration: number; onUpdate(t: { getValue(): number }): void; onComplete(): void; onStop(): void }
    let tween!: Counter
    Object.assign(scene, {
        events: new Phaser.Events.EventEmitter(),
        time: { delayedCall: () => ({ remove() {}, getRemaining: () => 1000 }) },
    })
    Object.assign(scene.tweens, {
        addCounter(c: Counter) {
            tween = c
            return { stop: c.onStop }
        },
        remove() {},
    })
    hero.restoreForm({ form: "bear", remaining: 1000, pending: false, rake: 0, energy: 0, rage: 0 })
    hero.target = enemy
    const damage = vi.spyOn(enemy, "takeDamage")
    hero.landAttack()
    const initial = tween
    const advance = (fraction: number) => tween.onUpdate({ getValue: () => fraction })
    advance(Math.acos(1 - 2 * threshold) / Math.PI + side * 0.001)
    const ids = new Map([[enemy, "victim"]])
    const saved = JSON.parse(JSON.stringify(pendingCombat(hero, ids, 0)))
    expect(saved.cleaves[0]).toMatchObject({ target: "victim", impacted: side > 0 })
    expect(damage).toHaveBeenCalledTimes(side > 0 ? 1 : 0)
    initial.onStop()
    hero.target = undefined
    resumeCombat(hero, saved, new Map([["victim", enemy]]))
    expect(tween.duration).toBeCloseTo(saved.cleaves[0].remaining)
    expect(hero.pendingCleaves(ids)).toEqual(saved.cleaves)
    const resumed = tween
    advance(1)
    resumed.onComplete()
    expect(damage).toHaveBeenCalledOnce()
    expect(hero.pendingCleaves(ids)).toEqual([])
    scene.events.emit("gamestate", "idle")
})
