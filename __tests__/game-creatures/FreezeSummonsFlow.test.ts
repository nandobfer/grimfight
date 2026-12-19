import "../support/skeletonRuntime"
import "../../src/game/scenes/Game"
import { afterEach, expect, it, vi } from "vitest"
import { EventEmitter } from "node:events"
import { createCombatArena } from "../support/combatArena"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import type { Creature } from "../../src/game/creature/Creature"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { slimeSplitHealthThreshold } from "../../src/game/creature/monsters/Slime"
import { Freeze } from "../../src/game/objects/StatusEffect/Freeze"
import { Dot } from "../../src/game/objects/StatusEffect/Dot"
import { Blizzard } from "../../src/game/fx/Blizzard"
import { TitanicHydra } from "../../src/game/systems/Items/artifact/TitanicHydra"
import { WinterTrait } from "../../src/game/systems/Traits/WinterTrait"
import { RNG } from "../../src/game/tools/RNG"
import { EventBus } from "../../src/game/tools/EventBus"

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

type Counter = {
    duration: number
    from: number
    to: number
    onUpdate(t: { getValue(): number; progress: number }): void
    onStop(): void
    onComplete(): void
}

function setup(name: string, reverse = false) {
    const arena = createCombatArena()
    const { scene, addEnemy, addPlayer } = arena
    if (reverse) Object.assign(arena.enemyTeam, { activeTraits: [] })
    Object.assign(arena.playerTeam.minions, { activeTraits: [] })
    Object.assign(scene, { events: new EventEmitter() })
    Object.defineProperty(scene, "arena", { value: { x: 384, y: 384, width: 768, height: 768 } })
    const counters = new Map<Counter, number>()
    Object.assign(scene.tweens, {
        addCounter(config: Counter) {
            if (config.onStop) counters.set(config, 0)
            return {
                stop() {
                    if (counters.delete(config)) config.onStop()
                },
                remove() {
                    counters.delete(config)
                },
            }
        },
    })
    const hero = (reverse ? addEnemy : addPlayer)(CharacterRegistry.create(name, scene, name), 300, 300)
    const opponent = reverse ? addPlayer : addEnemy
    const frame = (delta: number) => {
        arena.frame(delta)
        for (const [c, time] of counters) {
            const progress = Math.min(1, (time + delta) / c.duration)
            counters.set(c, time + delta)
            c.onUpdate({ progress, getValue: () => c.from + (c.to - c.from) * progress })
            if (progress === 1 && counters.delete(c)) c.onComplete()
        }
    }
    const charge = (u: Creature) => u.gainMana(u.maxMana - u.mana)
    const split = (u: Creature) => {
        u.takeDamage(u.health * (1 - slimeSplitHealthThreshold / 2), hero, "true")
        return u.team.getChildren().at(-1)!
    }
    const summon = (key: string) => {
        const master = opponent(
            key === "skeleton_necromancer" ? MonsterRegistry.create(key, scene) : CharacterRegistry.create(key, scene, key),
            340,
            300
        )
        master.target = hero
        charge(master)
        const child = master.team.minions.getChildren().find((u) => u.master === master)!
        expect(child.master).toBe(master)
        child.teleportTo(320, 300)
        return child
    }
    return { ...arena, frame, opponent, hero, charge, split, summon }
}

const sources = ["ymir", "passive", "jacrost", "winter", "jadis"]
const targets = ["zombie", "slime", "splash", "clone", "descendant", "skeleton_necromancer", "zairon", "chichi"]
const matrix = targets.flatMap((target) =>
    sources.filter((source) => target !== "splash" || !["passive", "winter"].includes(source)).map((source) => [source, target])
)

it.each(matrix)("%s freezes %s in combat", (source, key) => {
    const { hero, scene, opponent, summon, charge, split, frame, overlaps } = setup(
        source === "passive" ? "ymir" : source === "winter" ? "mordred" : source,
        ["zairon", "chichi"].includes(key)
    )
    let unit: Creature
    if (["zairon", "chichi", "skeleton_necromancer"].includes(key)) unit = summon(key)
    else {
        unit = opponent(MonsterRegistry.create(key === "zombie" ? key : "slime", scene), 330, 300)
        // Survive the opening Blizzard pulse and incidental attacks across two splits.
        unit.maxHealth = unit.health = unit.maxHealth * 100
        const generations = key === "descendant" ? 2 : ["splash", "clone"].includes(key) ? 1 : 0
        for (let i = 0; i < generations; i++) {
            const parent = unit
            unit = split(unit)
            expect(unit).not.toBe(parent)
            expect(unit.isClone).toBe(true)
            if (key !== "splash") for (let j = 0; j < 60 && !unit.canBeTargeted; j++) frame(25)
            expect(unit.isInvulnerable).toBe(key === "splash")
            unit.teleportTo(330, 300)
        }
    }
    hero.target = unit
    expect(unit.active).toBe(true)
    unit.target = hero
    vi.spyOn(RNG, "chance").mockReturnValue(0)
    if (source === "passive") hero.takeDamage(1, unit, "true")
    else if (source === "winter") {
        const winter = new WinterTrait([hero.name])
        winter.activeStage = Math.min(...winter.stages.keys())
        winter.applyModifier(hero)
        unit.takeDamage(1, hero, "true")
        winter.removeFrom(hero)
    } else {
        charge(hero)
        if (source === "jadis") {
            const contacts = overlaps.filter((o) => o.projectile instanceof Blizzard)
            expect(contacts.length).toBe(2)
            expect(contacts[0].group === hero.getEnemyTeam()).toBe(true)
            expect(contacts[1].group === hero.getEnemyTeam().minions).toBe(true)
            const hit = contacts.find((o) => o.group?.contains(unit))!
            hit.callback(hit.projectile, unit)
        } else for (let i = 0; i < 100 && !unit.frozen; i++) frame(16)
    }
    expect(unit.frozen).toBe(true)
    const ice = [...unit.statusEffects].find((s) => s instanceof Freeze)!
    expect(ice.user).toBe(hero)
    expect(ice.fxSprite?.active).toBe(true)
    const { x, y, mana, energy } = unit
    const attack = vi.fn(),
        cast = vi.fn()
    unit.on("afterAttack", attack)
    unit.on("cast", cast)
    for (let i = 0; i < 3; i++) {
        unit.gainMana(1)
        unit.gainEnergy(1)
        frame(16)
        expect(unit.frozen).toBe(true)
        expect(unit).toMatchObject({ x, y, mana, energy, attacking: false, casting: false })
        expect(unit.body.moves).toBe(false)
    }
    expect(attack).not.toHaveBeenCalled()
    expect(cast).not.toHaveBeenCalled()
    expect(hero.frozen).toBe(false)
    scene.disposeRoundResources()
    expect(unit.frozen).toBe(false)
})

it.each([...new Set(Skeleton.weightedList)])("includes summoned %s in the Nova", (variant) => {
    const { hero, summon, charge, frame } = setup("ymir")
    vi.spyOn(RNG, "weightedPick").mockReturnValueOnce(variant)
    const unit = summon("skeleton_necromancer")
    expect(unit.name).toBe(variant)
    hero.target = unit
    charge(hero)
    for (let i = 0; i < 50 && !unit.frozen; i++) frame(16)
    expect(unit.frozen).toBe(true)
})

it.each(["ymir", "jacrost"])("includes a summon born during %s but respects the impact window", (name) => {
    const { hero, scene, opponent, charge, frame, summon } = setup(name)
    const control = opponent(MonsterRegistry.create("zombie", scene), 320, 300)
    const inactive = opponent(MonsterRegistry.create("zombie", scene), 320, 300).setActive(false)
    const far = opponent(MonsterRegistry.create("zombie", scene), 5000, 300)
    hero.target = control
    charge(hero)
    const early = summon("skeleton_necromancer")
    for (let i = 0; i < 100 && !control.frozen; i++) frame(16)
    expect(control.frozen && early.frozen).toBe(true)
    const late = summon("skeleton_necromancer")
    for (let i = 0; i < 10; i++) frame(16)
    expect(late.frozen).toBe(name === "ymir")
    expect(far.frozen).toBe(name === "jacrost")
    expect(inactive.frozen).toBe(false)
    expect(hero.frozen).toBe(false)
    scene.disposeRoundResources()
})

it.each(["ymir", "jacrost"])("%s directly freezes an existing clone for the same time as a common enemy", (name) => {
    const { hero, scene, opponent, charge, frame, split } = setup(name)
    const root = opponent(MonsterRegistry.create("slime", scene), 330, 300)
    const clone = split(root)
    expect(clone.isClone).toBe(true)
    for (let i = 0; i < 100 && clone.isInvulnerable; i++) frame(25)
    expect(clone.isInvulnerable).toBe(false)
    expect(clone.frozen).toBe(false)
    clone.teleportTo(330, 300)
    const control = opponent(MonsterRegistry.create("zombie", scene), 300, 330)
    hero.target = control
    charge(hero)
    for (let i = 0; i < 100 && !control.frozen && !clone.frozen; i++) frame(16)
    expect([control.frozen, clone.frozen]).toEqual([true, true])
    const ice = [...control.statusEffects].find((s) => s instanceof Freeze && s.user === hero)!
    frame(ice.duration - ice.totalTimePassed - 1)
    expect([control.frozen, clone.frozen]).toEqual([true, true])
    frame(1)
    expect([control.frozen, clone.frozen]).toEqual([false, false])
    scene.disposeRoundResources()
})

it("does not reward or renew an inherited contact during the same Nova", () => {
    const { hero, scene, opponent, charge, frame, split } = setup("ymir")
    const root = opponent(MonsterRegistry.create("slime", scene), 310, 300)
    const shield = vi.spyOn(hero, "gainShield")
    hero.target = root
    charge(hero)
    for (let i = 0; i < 50 && !root.frozen; i++) frame(16)
    expect(root.frozen).toBe(true)
    const clone = split(root)
    expect(clone.frozen).toBe(true)
    frame(200)
    expect(shield).toHaveBeenCalledTimes(1)
    expect(clone.statusEffects.size).toBe(1)
})

it("resolves Frozen Blades before Titanic Hydra splits the Slime on Rukia's basic attack", () => {
    const { hero: rukia, scene, addEnemy, enemyTeam } = setup("rukia")
    const slime = addEnemy(MonsterRegistry.create("slime", scene), 320, 300)
    const hydra = new TitanicHydra(scene)
    hydra.reapply(rukia)
    vi.spyOn(rukia, "calculateDamage").mockImplementation((value) => ({ value, crit: false }))
    rukia.maxHealth = 2000
    slime.armor = slime.shield = 0
    const threshold = slime.maxHealth * slimeSplitHealthThreshold
    const hp = threshold + rukia.attackDamage + 20
    slime.health = hp
    const hits = vi.spyOn(slime, "takeDamage")
    rukia.target = slime
    rukia.landAttack()
    expect(hits.mock.calls.map((args) => args[5])).toEqual(["Attack", `${rukia.abilityName}: Passive`, hydra.name])
    const [basic, passive, cone] = hits.mock.results.map((result) => result.value as number)
    expect(passive).toBeGreaterThan(0)
    expect(hp - basic - passive).toBeGreaterThan(threshold)
    expect(hp - basic - cone).toBeLessThanOrEqual(threshold)
    const halves = enemyTeam.getChildren()
    expect(halves).toHaveLength(2)
    for (const half of halves) expect(half.health).toBeCloseTo(hp - basic - passive - cone)
    scene.disposeRoundResources()
})

it("resolves Titanic Hydra on a launched arrow while Jacrost blocks the archer's mana and reactions", () => {
    const { hero, scene, addPlayer, addEnemy, playAnimation, resolveProjectiles, charge, frame } = setup("jacrost", true)
    scene.state = "idle"
    Object.assign(scene.playerTeam, { saveCurrentCharacters() {} })
    Object.assign(scene, { saveProgress() {} })
    const archer = addPlayer(CharacterRegistry.create("laherce", scene, "holder"), 180, 300)
    const hydra = new TitanicHydra(scene)
    expect(archer.requestEquip(hydra)).toBe(hydra)
    const behind = addEnemy(MonsterRegistry.create("zombie", scene), 325, 300)
    scene.state = "fighting"
    archer.target = hero
    hero.target = archer
    archer.startAttack()
    playAnimation(archer)
    charge(hero)
    for (let i = 0; i < 100 && !archer.frozen; i++) frame(16)
    expect(archer.frozen).toBe(true)
    const mana = archer.mana
    const victimHp = hero.health + hero.shield
    const behindHp = behind.health + behind.shield
    const primary = vi.spyOn(hero, "takeDamage")
    const secondary = vi.spyOn(behind, "takeDamage")
    resolveProjectiles()
    expect(primary.mock.calls.map((args) => args[5])).toEqual(["Attack", hydra.name])
    expect(secondary.mock.calls.map((args) => args[5])).toEqual([hydra.name])
    expect(primary.mock.results[1].value).toBeGreaterThan(0)
    expect(secondary.mock.results[0].value).toBeGreaterThan(0)
    expect(hero.health + hero.shield).toBeLessThan(victimHp)
    expect(behind.health + behind.shield).toBeLessThan(behindHp)
    expect(archer.mana).toBe(mana)
    expect(archer.frozen).toBe(true)
    scene.disposeRoundResources()
})

it("keeps a launched arrow in flight without triggering the frozen summon’s post-attack reactions", () => {
    const { hero, summon, record, playAnimation, resolveProjectiles, charge, frame } = setup("jacrost")
    vi.spyOn(RNG, "weightedPick").mockReturnValueOnce("skeleton_archer")
    const archer = record(summon("skeleton_necromancer"))
    archer.target = hero
    hero.target = archer
    const reaction = vi.fn()
    archer.on("afterAttack", reaction)
    archer.startAttack()
    playAnimation(archer)
    charge(hero)
    for (let i = 0; i < 100 && !archer.frozen; i++) frame(16)
    expect(archer.frozen).toBe(true)
    const before = hero.health + hero.shield
    resolveProjectiles()
    expect(hero.health + hero.shield).toBeLessThan(before)
    expect(reaction).not.toHaveBeenCalled()
})

it("keeps the same deadline when Blizzard damage splits a Slime during its status update", () => {
    const { hero, scene, opponent, charge, frame, overlaps, enemyTeam } = setup("jadis")
    const root = opponent(MonsterRegistry.create("slime", scene), 310, 300)
    hero.target = root
    charge(hero)
    const contact = overlaps.find((o) => o.projectile instanceof Blizzard && o.group === enemyTeam)!
    contact.callback(contact.projectile, root)
    const freeze = [...root.statusEffects].find((s) => s instanceof Freeze)!
    const dot = [...root.statusEffects].find((s) => s instanceof Dot)!
    root.health = Math.ceil(root.maxHealth * slimeSplitHealthThreshold) + 1
    vi.spyOn(hero, "calculateDamage").mockReturnValue({ value: root.health / 2, crit: false })
    frame(16)
    const clone = enemyTeam.getChildren().at(-1)!
    expect(clone.isClone).toBe(true)
    expect(clone.frozen).toBe(true)
    expect(clone.statusEffects.size).toBe(1)
    contact.callback(contact.projectile, clone)
    contact.callback(contact.projectile, clone)
    expect([...clone.statusEffects].filter((s) => s instanceof Dot && s !== dot)).toHaveLength(1)
    expect([...clone.statusEffects].filter((s) => s instanceof Freeze)).toHaveLength(1)
    vi.mocked(hero.calculateDamage).mockReturnValue({ value: 1, crit: false })
    frame(freeze.duration - freeze.totalTimePassed - 1)
    expect(root.frozen && clone.frozen).toBe(true)
    frame(1)
    expect(root.frozen).toBe(false)
    expect(clone.frozen).toBe(false)
})
