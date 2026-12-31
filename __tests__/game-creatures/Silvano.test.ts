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
import { createCreatureScene } from "../support/creatureWorld"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import type { Silvano } from "../../src/game/creature/classes/Silvano"
import { formationFor } from "../../src/game/creature/character/BeastPlacement"
import { cellToCenter, worldToCell } from "../../src/game/creature/character/BoardPlacement"
import { type Character } from "../../src/game/creature/character/Character"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { createCombatArena } from "../support/combatArena"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import * as numbers from "../../src/game/ui/DamageNumbers"
import { FeralTrait } from "../../src/game/systems/Traits/FeralTrait"
import { DruidTrait } from "../../src/game/systems/Traits/DruidTrait"
import { NatureBolt } from "../../src/game/objects/Projectile/NatureBolt"
import { AdventureCombatState, DISENGAGE_MS } from "../../src/game/systems/Adventure/AdventureCombatState"
import { AdventureEquipment } from "../../src/game/systems/Adventure/Economy/AdventureEquipment"
const g = { cols: 5, rows: 6, allowedRowStart: 3, cellW: 64, cellH: 64, left: 0, top: 0 }
function board(row = 3) {
    const units: Character[] = []
    const { scene } = createCreatureScene({
        events: new Phaser.Events.EventEmitter(),
        enemyTeam: { getChildren: () => [] },
        grid: {
            ...g,
            geometry: () => g,
            worldToCell: (x: number, y: number) => worldToCell(g, x, y),
            cellToCenter: (col: number, row: number) => cellToCenter(g, { col, row }),
            getBandForRow: (r: number) => ["front", "middle", "back"][r - 3],
        },
    })
    const m = CharacterRegistry.create("silvano", scene, "one") as Silvano
    const team = {
        contains: (u: Character) => u === m,
        getChildren: () => [m, ...units],
        activeTraits: [],
        auras: new Set(),
        augments: new Set(),
        minions: {
            add: (u: Character) => {
                units.push(u)
                u.once("destroy", () => units.splice(units.indexOf(u), 1))
            },
        },
        placeAt: (u: Character, p: { x: number; y: number }) => {
            u.boardX = p.x
            u.boardY = p.y
            u.setPosition(p.x, p.y)
        },
    }
    Object.assign(scene, { playerTeam: team })
    m.team = scene.playerTeam
    team.placeAt(m, cellToCenter(g, { col: 2, row }))
    m.refreshStats()
    expect(m.bond.deploy()).toBe(true)
    return { scene, m, units, team }
}
it("reserves both physical slots or neither", () => {
    const geometry = { ...g, cols: 3, rows: 4 },
        center = { col: 1, row: 3 }
    expect(formationFor(geometry, [], center)).toHaveLength(2)
    expect(formationFor(geometry, [{ boardX: 32, boardY: 224 }], center)).toBeUndefined()
})
function battle(row: number) {
    const a = createCombatArena()
    const { scene } = a
    const effects: Phaser.GameObjects.Sprite[] = []
    Object.assign(scene, {
        events: new Phaser.Events.EventEmitter(),
        perRoundFx: { add: (s: Phaser.GameObjects.Sprite) => effects.push(s) },
        audioDirector: undefined,
    })
    Object.assign(scene.grid, g, {
        geometry: () => g,
        worldToCell: (x: number, y: number) => worldToCell(g, x, y),
        cellToCenter: (col: number, row: number) => cellToCenter(g, { col, row }),
        getBandForRow: (r: number) => ["front", "middle", "back"][r - 3],
    })
    Object.assign(a.playerTeam, {
        placeAt: (u: Character, p: { x: number; y: number }) => {
            u.boardX = p.x
            u.boardY = p.y
            u.teleportTo(p.x, p.y)
        },
    })
    const m = a.addPlayer(CharacterRegistry.create("silvano", scene, "hero") as Silvano, 160, row * 64 + 32)
    m.boardX = m.x
    m.boardY = m.y
    expect(m.bond.deploy()).toBe(true)
    const [u, v] = m.bond.beasts
    const enemy = a.addEnemy(MonsterRegistry.create("skeleton", scene), u.x, u.y - 28)
    enemy.health = enemy.maxHealth = 10000
    Object.assign(enemy.body, { x: enemy.x - 10, y: enemy.y - 10, width: 20, height: 20 })
    for (const pet of [u, v]) a.record(pet)
    const attack = (pet: typeof u) => {
        pet.target = enemy
        pet.startAttack()
        a.playAnimation(pet)
    }
    return { ...a, m, u, v, enemy, effects, attack }
}
it("renews the call on two normal mana cycles and adds grief once when the master falls", () => {
    const { m, u, v, enemy, effects } = battle(3)
    const spent: number[] = [],
        before: number[] = []
    const cast = m.startCastingAbility.bind(m)
    vi.spyOn(m, "startCastingAbility").mockImplementation(() => {
        before.push(m.mana)
        cast()
        spent.push(m.mana)
    })
    const speed = u.getAttackingSpeed(),
        ad = v.attackDamage
    m.regenMana(0)
    expect(before).toEqual([])
    for (let i = 0; i < 2; i++) {
        for (let n = 0; n < 2000 && spent.length === i; n++) m.regenMana(20)
        expect(before[i]).toBe(m.maxMana)
        expect(spent[i]).toBe(0)
        expect(u.getAttackingSpeed()).toBeCloseTo(speed * (1 + u.call / 100))
    }
    expect(new Set(effects.filter((f) => "effect" in f && f.effect === "call")).size).toBe(2)
    m.takeDamage(m.maxHealth * 3, enemy, "normal")
    expect(v.attackDamage).toBeGreaterThan(ad)
    const after = v.attackDamage
    u.takeDamage(u.maxHealth * 3, enemy, "normal")
    expect(v.attackDamage).toBe(after)
    v.selfUpdate(v.remaining)
    expect(v.call).toBe(0)
    expect(v.mourning).toBe(true)
    expect(v.attackDamage).toBe(after)
})
it("the raven ignores area damage aloft, dives twice through regeneration and exposes itself", () => {
    const { u, enemy, effects } = battle(5)
    const text = vi.spyOn(numbers, "showDamageText")
    expect(u.name).toBe("pastor_raven")
    const hp = u.health
    u.takeDamage(20, enemy, "normal")
    expect(u.health).toBe(hp)
    expect(u.canBeTargeted).toBe(false)
    for (let n = 0; n < 2; n++) {
        const before = enemy.health,
            index = effects.length
        text.mockClear()
        for (let i = 0; i < 1000 && enemy.health === before; i++) u.update(20 * i, 20)
        expect(enemy.health).toBeLessThan(before)
        expect(text).toHaveBeenCalledTimes(1)
        expect(effects.slice(index)).toHaveLength(1)
        expect(u.canBeTargeted).toBe(true)
        const exposed = u.health
        u.takeDamage(10, enemy, "normal")
        expect(u.health).toBeLessThan(exposed)
    }
    expect(new Set(effects).size).toBe(2)
    text.mockRestore()
})
it("both wolves land independent Rakes through their basic attacks", () => {
    const { u, v, enemy, attack } = battle(4)
    for (const wolf of [u, v]) {
        wolf.teleportTo(enemy.x + 12, enemy.y)
        expect(wolf.name).toBe("pastor_wolf")
        for (let i = 0; i < 20 && wolf.rage < wolf.maxRage; i++) attack(wolf)
        expect(wolf.rage).toBe(wolf.maxRage)
        attack(wolf)
        expect(wolf.rage).toBe(0)
    }
    expect([...enemy.statusEffects].map((e) => e.user)).toEqual([u, v])
    const hp = enemy.health
    enemy.selfUpdate(100)
    expect(enemy.health).toBeLessThan(hp)
})
it("bear takes damage to charge the frontal sweep and hits across the front", () => {
    const { u, enemy, attack, addEnemy, scene } = battle(3)
    const second = addEnemy(MonsterRegistry.create("skeleton", scene), enemy.x + 56, enemy.y)
    Object.assign(second.body, { x: second.x - 10, y: second.y - 10, width: 20, height: 20 })
    const hp = second.health
    for (let i = 0; i < 20 && u.rage < u.maxRage; i++) u.takeDamage(u.maxHealth / 10, enemy, "normal")
    expect(u.rage).toBe(u.maxRage)
    attack(u)
    expect(second.health).toBeLessThan(hp)
    expect(enemy.health).toBeLessThan(enemy.maxHealth)
    expect(u.rage).toBe(0)
})
it("launches from the staff and deals physical damage on projectile contact", () => {
    const { m, enemy, playAnimation, resolveProjectiles, overlaps } = battle(4)
    m.target = enemy
    const hp = enemy.health
    m.startAttack()
    playAnimation(m)
    const shot = overlaps.find((o) => o.projectile instanceof NatureBolt)?.projectile
    expect(shot?.active).toBe(true)
    expect(enemy.health).toBe(hp)
    resolveProjectiles()
    expect(enemy.health).toBeLessThan(hp)
    expect(shot?.active).toBe(false)
})
it("retains full mana without living beasts", () => {
    const { m, u, v, enemy } = battle(3)
    for (const pet of [u, v]) pet.takeDamage(pet.maxHealth * 3, enemy, "normal")
    const cast = vi.spyOn(m, "castAbility")
    for (let n = 0; n < 2000 && m.mana < m.maxMana; n++) m.regenMana(20)
    expect(m.mana).toBe(m.maxMana)
    expect(cast).not.toHaveBeenCalled()
})
it("applies the real Druid count and Feral changes separately to each bear", () => {
    const { m, u, v, enemy, addPlayer, scene } = battle(3)
    const other = addPlayer(CharacterRegistry.create("helyna", scene, "ally"))
    const druid = new DruidTrait(["silvano", "helyna"]),
        feral = new FeralTrait(["silvano", "helyna"])
    for (const trait of [druid, feral]) trait.startApplying([m, other])
    Object.assign(m.team, { activeTraits: [druid, feral] })
    m.refreshStats()
    expect(druid.druidsCount).toBe(2)
    expect(u.maxHealth).toBeGreaterThan(u.baseMaxHealth)
    expect(u.attackDamage).toBe(v.attackDamage)
    for (let n = 0; n < 30 && u.health / u.maxHealth > 0.25; n++) u.takeDamage(u.maxHealth * 0.06, enemy, "normal")
    expect(u.active).toBe(true)
    expect(u.attackDamage).toBeGreaterThan(v.attackDamage)
    expect(feral.isThreatened(u)).toBe(true)
    expect(feral.isThreatened(v)).toBe(false)
})
it("keeps the round alive in flight, then offers the last raven to a normal enemy attack", () => {
    const { m, u, v, enemy, playerTeam, playAnimation } = battle(5)
    m.takeDamage(m.maxHealth * 3, enemy, "normal")
    expect(playerTeam.isWiped()).toBe(false)
    enemy.newTarget()
    expect(enemy.target).toBeFalsy()
    for (const pet of [u, v]) {
        for (let i = 0; i < 1000 && !pet.canBeTargeted; i++) pet.update(i * 20, 20)
        enemy.teleportTo(pet.x, pet.y + 10)
        enemy.newTarget()
        expect(enemy.target).toBe(pet)
        const before = pet.health
        enemy.withTargetUpdate()
        playAnimation(enemy)
        expect(pet.health).toBeLessThan(before)
        for (let n = 0; n < 100 && pet.active; n++) {
            enemy.withTargetUpdate()
            playAnimation(enemy)
        }
        expect(pet.active).toBe(false)
    }
    expect(playerTeam.isWiped()).toBe(true)
})
it("lets the last flying pair finish the enemy after Silvano falls", () => {
    const { m, u, v, enemy, enemyTeam } = battle(5)
    m.takeDamage(m.maxHealth * 3, enemy, "normal")
    enemy.health = 1
    for (let i = 0; i < 1000 && enemy.active; i++) for (const pet of [u, v]) pet.update(i * 20, 20)
    expect(enemyTeam.isWiped()).toBe(true)
})
it("keeps a dead slot closed during companion combat and replaces it once on disengagement", () => {
    const { m, u, v, enemy, scene } = battle(3)
    let now = 0
    Object.assign(scene, {
        combatClock: {
            get nowMs() {
                return now
            },
        },
    })
    const gear = Object.create(AdventureEquipment.prototype) as AdventureEquipment
    for (const actor of [m, u, v]) actor.adventureCombat = new AdventureCombatState(actor, () => {})
    v.adventureCombat!.contact(enemy)
    expect(m.adventureCombat!.fighting).toBe(true)
    u.takeDamage(3 * u.maxHealth, enemy, "normal")
    m.bond.explore(false, gear)
    expect(m.bond.beasts[0]).toBe(u)
    now += DISENGAGE_MS + 1
    for (const actor of [m, u, v]) actor.adventureCombat!.advance()
    m.bond.explore(true, gear)
    expect(m.bond.beasts[0]).toBe(u)
    m.bond.explore(false, gear)
    const pair = [...m.bond.beasts]
    expect(pair).toHaveLength(2)
    expect(pair).toContain(v)
    expect(pair).not.toContain(u)
    m.bond.explore(false, gear)
    expect(m.bond.beasts).toEqual(pair)
})
it("locks species to the shepherd and preserves independent positions", () => {
    const { m, units, team } = board()
    expect(units.map((u) => u.name)).toEqual(["pastor_bear", "pastor_bear"])
    team.placeAt(units[0], cellToCenter(g, { col: 4, row: 5 }))
    m.bond.remember()
    const formation = m.getDto().formation
    for (const [row, name] of [
        [4, "pastor_wolf"],
        [5, "pastor_raven"],
    ] as const) {
        team.placeAt(m, cellToCenter(g, { col: 2, row }))
        m.bond.deploy()
        m.bond.deploy()
        expect(units.map((u) => u.name)).toEqual([name, name])
        expect(m.getDto().formation).toEqual(formation)
    }
    m.destroy()
    expect(units).toHaveLength(0)
})
it("only the attacking wolf earns its inherited Guinsoo stack", () => {
    const { m, u, v, scene, attack } = battle(4)
    const item = ItemRegistry.create("guinsoo", scene)
    item.id = "blade"
    m.equipment.attach(item)
    m.refreshStats()
    const speeds = [m.attackSpeed, u.attackSpeed, v.attackSpeed]
    attack(u)
    expect(u.attackSpeed).toBeGreaterThan(speeds[1])
    expect(v.attackSpeed).toBe(speeds[2])
    expect(m.attackSpeed).toBe(speeds[0])
})
it("mirrors items into distinct scopes without changing the originals", () => {
    const { m, units, scene } = board()
    const item = ItemRegistry.create("rabadon", scene, true)
    item.id = "hat"
    item.inherited = true
    m.equipment.attach(item)
    m.refreshStats()
    const copies = units.map((u) => [...u.items][0])
    expect(new Set([item, ...copies]).size).toBe(3)
    const ap = units[0].abilityPower
    m.refreshStats()
    expect(units[0].abilityPower).toBe(ap)
    expect([...units[0].items][0]).toBe(copies[0])
    m.equipment.detach(item)
    m.refreshStats()
    expect(units[0].abilityPower).toBeLessThan(ap)
    expect(units[1].items.size).toBe(0)
})
