import "../support/skeletonRuntime"
import "../../src/game/scenes/Game"
import { afterEach, expect, it, vi } from "vitest"
import { createCombatArena } from "../support/combatArena"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { Slime, slimeSplitHealthThreshold } from "../../src/game/creature/monsters/Slime"
import { SLIME_MAX_SPLIT_GENERATIONS } from "../../src/game/creature/monsters/SlimeSplitPolicy"
import { Freeze } from "../../src/game/objects/StatusEffect/Freeze"
import { EventBus } from "../../src/game/tools/EventBus"
import { RNG } from "../../src/game/tools/RNG"
import { WinterTrait } from "../../src/game/systems/Traits/WinterTrait"

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

function setup() {
    const arena = createCombatArena()
    const hero = arena.addPlayer(CharacterRegistry.create("ymir", arena.scene, "caster"), 120, 120)
    const root = arena.addEnemy(new Slime(arena.scene), 170, 120)
    const applied = vi.fn()
    hero.on("freeze-applied", applied)
    const split = (parent: Slime) => {
        parent.takeDamage(parent.health * (1 - slimeSplitHealthThreshold / 2), hero, "true")
        return arena.enemyTeam.getChildren().at(-1) as Slime
    }
    return { ...arena, hero, root, split, applied }
}

const ice = (unit: Slime) => [...unit.statusEffects].filter((s): s is Freeze => s instanceof Freeze)

it("keeps both deadlines, independent shells and one shield per actual application", () => {
    const { root, hero, applied, split, frame } = setup()
    const shield = vi.spyOn(hero, "gainShield")
    const short = new Freeze(root, hero, 500)
    const long = new Freeze(root, hero, 4000)
    short.start()
    frame(100)
    long.start()
    frame(150)
    const clone = split(root)
    expect(clone.isClone).toBe(true)
    expect(ice(clone)).toHaveLength(2)
    expect(ice(clone).every((s) => s.user === hero)).toBe(true)
    const shell = ice(clone)[0].fxSprite!
    expect(shell.active).toBe(true)
    expect(shell).not.toBe(short.fxSprite)
    expect(shell).toBe(ice(clone)[1].fxSprite)
    frame(short.duration - short.totalTimePassed)
    for (const half of [root, clone]) {
        expect(half.frozen).toBe(true)
        expect(ice(half)).toHaveLength(1)
    }
    for (let i = 0; i < 50 && !clone.canBeTargeted; i++) frame(50)
    expect(clone.canBeTargeted).toBe(true)
    expect(clone.frozen).toBe(true)
    const grandchild = split(clone)
    expect(grandchild).not.toBe(clone)
    expect(grandchild.frozen).toBe(true)
    expect(applied).toHaveBeenCalledTimes(2)
    expect(shield).toHaveBeenCalledTimes(2)
    frame(long.duration - long.totalTimePassed - 1)
    const family = [root, clone, grandchild]
    expect(family.every((u) => u.frozen && !u.attacking && !u.casting)).toBe(true)
    frame(1)
    expect(family.every((u) => !u.frozen && !ice(u).length)).toBe(true)
    expect(shell.active).toBe(false)
})

it("inherits Winter from the threshold hit; thaw does not release the splash", () => {
    const { hero, root, frame, split, applied } = setup()
    const winter = new WinterTrait([hero.name])
    winter.activeStage = Math.min(...winter.stages.keys())
    winter.applyModifier(hero)
    vi.spyOn(RNG, "chance").mockReturnValue(0)
    const clone = split(root)
    winter.removeFrom(hero)
    expect(clone.frozen).toBe(true)
    expect(applied).toHaveBeenCalledExactlyOnceWith(root)
    ice(root)[0].cancel()
    expect(clone.frozen).toBe(true)
    ice(clone)[0].cancel()
    frame(1)
    expect(clone).toMatchObject({ frozen: false, attackLocked: true, moveLocked: true, manaLocked: true, canBeTargeted: false })
})

it("leaves a refused split untouched", () => {
    const { root, hero, split, enemyTeam } = setup()
    root.splitGeneration = SLIME_MAX_SPLIT_GENERATIONS
    const freeze = new Freeze(root, hero, 100)
    freeze.start()
    split(root)
    expect(enemyTeam.getLength()).toBe(1)
    expect(ice(root)[0]).toBe(freeze)
    expect(root.frozen).toBe(true)
})

it("keeps the other half frozen on death and releases its shell on round disposal", () => {
    const { root, hero, split, frame, scene } = setup()
    new Freeze(root, hero, 5000).start()
    const clone = split(root)
    const shell = ice(clone)[0].fxSprite!
    frame(2000)
    root.takeDamage(root.health * 2, hero, "true")
    expect(root.active).toBe(false)
    expect(clone.frozen).toBe(true)
    scene.disposeRoundResources()
    expect(shell.active).toBe(false)
    expect(clone.frozen).toBe(false)
})
