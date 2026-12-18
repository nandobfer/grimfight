import { describe, expect, it, vi } from "vitest"
import { FakeEmitter, FakeScene } from "../support/fakePhaser"

vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
// Visual feedback is outside these flows: the effects are replaced by inert stand-ins.
vi.mock("../../src/game/fx/SoulParticles", () => ({ SoulParticles: class {} }))
vi.mock("../../src/game/fx/DeathSkullFx", () => ({ DeathSkullFx: class {} }))

// The creature, item and monster registries import each other; load them in an order that resolves the cycles.
await import("../../src/game/creature/classes/Banguela")
await import("../../src/game/systems/Items/ItemRegistry")
await import("../../src/game/creature/monsters/MonsterRegistry")
const { Creature } = await import("../../src/game/creature/Creature")
const { Crownguard } = await import("../../src/game/systems/Items/completed/Crownguard")
const { Titanresolve } = await import("../../src/game/systems/Items/completed/Titanresolve")
const { SmiteAura } = await import("../../src/game/systems/Aura/SmiteAura")
const { ClericTrait } = await import("../../src/game/systems/Traits/ClericTrait")
const { DeathEaterTrait } = await import("../../src/game/systems/Traits/DeathEaterTrait")
const { FeralTrait } = await import("../../src/game/systems/Traits/FeralTrait")
const { ResourceScopes } = await import("../../src/game/tools/ResourceScopes")
const { Lifetime } = await import("../../src/game/tools/Lifetime")
const { RNG } = await import("../../src/game/tools/RNG")

// The fake Phaser has no UUID helper; aura ids only need to be distinct.
let uuidSequence = 0
vi.spyOn(RNG, "uuid").mockImplementation(() => `uuid-${++uuidSequence}`)

type CreatureInstance = InstanceType<typeof Creature>
type ItemLike = InstanceType<typeof Crownguard> | InstanceType<typeof Titanresolve>
type TraitLike = InstanceType<typeof ClericTrait> | InstanceType<typeof DeathEaterTrait> | InstanceType<typeof FeralTrait>

const COMBAT_EVENTS = ["damage-taken", "basic-attack-taken", "dealt-damage", "dealt-damage-crit", "healed", "cast", "kill", "died", "gain-shield", "shield-broken", "destroy"]

/** Graphics stand-in for the Feral threatened visual. */
class FakeGraphics {
    active = true
    setBlendMode() {
        return this
    }
    setDepth() {
        return this
    }
    clear() {
        return this
    }
    lineStyle() {
        return this
    }
    strokeEllipse() {
        return this
    }
    fillStyle() {
        return this
    }
    fillCircle() {
        return this
    }
    destroy() {
        this.active = false
    }
}

function createScene() {
    const scene = new FakeScene()
    const graphics: FakeGraphics[] = []
    Object.assign(scene.add, {
        graphics: () => {
            const graphic = new FakeGraphics()
            graphics.push(graphic)
            return graphic
        },
    })
    return { scene, graphics }
}

/** Real Creature (base class logic) on the fake Phaser runtime, without its UI or physics. */
function createCreature(scene: FakeScene, name = "unit") {
    const creature = Object.create(Creature.prototype) as CreatureInstance & FakeEmitter
    const team = new FakeEmitter()
    const shields: number[] = []
    Object.assign(creature, {
        scene,
        name,
        active: true,
        x: 0,
        y: 0,
        scaleX: 1,
        scaleY: 1,
        depth: 0,
        items: new Set(),
        auras: new Set(),
        buffs: new Set(),
        resourceScopes: new ResourceScopes(),
        inputListeners: new Lifetime(),
        team,
        health: 100,
        maxHealth: 100,
        baseMaxHealth: 100,
        attackDamage: 10,
        baseAttackDamage: 10,
        abilityPower: 10,
        baseAbilityPower: 10,
        attackSpeed: 1,
        baseAttackSpeed: 1,
        armor: 0,
        scale: 1,
        baseScale: 1,
        shield: 0,
        isRefreshing: false,
        gainShield: (value: number) => shields.push(value),
        addStatPercent(this: Record<string, number>, stat: string, percent: number) {
            this[stat] += (this[stat] * percent) / 100
        },
        revive: vi.fn(),
        removeFromEnemyTarget: vi.fn(),
        teleportTo: vi.fn(),
    })
    return { creature, team, shields }
}

/** Real item instance (its modifier logic) without building the sprite. */
function createItem<T extends ItemLike>(ItemClass: { prototype: T }, scene: FakeScene, id: string): T {
    const item = Object.create(ItemClass.prototype) as T
    Object.assign(item, { id, scene, name: id, stacks: 0 })
    return item
}

function equip(creature: CreatureInstance, item: ItemLike) {
    creature.items.add(item)
    item.user = creature
    item.applyModifier(creature)
}

function activeTrait<T extends TraitLike>(TraitClass: new (comp: string[]) => T, name: string): T {
    const trait = new TraitClass([name])
    trait.activeStage = Math.min(...trait.stages.keys())
    return trait
}

function listenerCounts(creature: FakeEmitter, team: FakeEmitter, scene: FakeScene) {
    return {
        creature: Object.fromEntries(COMBAT_EVENTS.map((event) => [event, creature.listenerCount(event)])),
        teamDied: team.listenerCount("died"),
        sceneGameState: scene.events.listenerCount("gamestate"),
        sceneUpdate: scene.events.listenerCount("update"),
        timers: scene.time.pending,
    }
}

describe("modifier resources stay stable across refresh cycles", () => {
    it("100 refresh cycles of items, aura and traits keep the counts of the warm-up", () => {
        const { scene } = createScene()
        const { creature, team } = createCreature(scene, "cleric")
        const caster = { calculateDamage: () => ({ value: 1, crit: false }), abilityPower: 10 }
        const aura = new SmiteAura(caster as never)
        const cleric = activeTrait(ClericTrait, "cleric")
        const deathEater = activeTrait(DeathEaterTrait, "cleric")

        equip(creature, createItem(Crownguard, scene, "crown-1"))
        equip(creature, createItem(Titanresolve, scene, "titan-1"))
        creature.auras.add(aura)

        const refresh = () => {
            creature.applyItems()
            creature.applyAuras()
            cleric.tryApply(creature as never)
            deathEater.tryApply(creature as never)
        }

        refresh()
        const warmUp = listenerCounts(creature, team, scene)
        const warmUpScopes = creature.resourceScopes.size

        for (let cycle = 0; cycle < 100; cycle++) refresh()

        expect(listenerCounts(creature, team, scene)).toEqual(warmUp)
        expect(creature.resourceScopes.size).toBe(warmUpScopes)
        expect(warmUp.sceneGameState).toBe(1)
        expect(warmUp.teamDied).toBe(1)
    })
})

describe("each source triggers once and stops when removed", () => {
    it("an equipped item acts once per trigger and stops acting after it is unequipped", () => {
        const { scene } = createScene()
        const { creature, shields } = createCreature(scene)
        const crown = createItem(Crownguard, scene, "crown")

        equip(creature, crown)
        for (let refresh = 0; refresh < 5; refresh++) creature.applyItems()

        scene.events.emit("gamestate", "fighting")
        expect(shields).toHaveLength(1)

        creature.detachItem(crown)
        scene.events.emit("gamestate", "fighting")

        expect(shields).toHaveLength(1)
        expect(scene.events.listenerCount("gamestate")).toBe(0)
        expect(creature.resourceScopes.size).toBe(0)
    })

    it("two copies of the same item stay independent", () => {
        const { scene } = createScene()
        const { creature, shields } = createCreature(scene)
        const first = createItem(Crownguard, scene, "crown-a")
        const second = createItem(Crownguard, scene, "crown-b")
        equip(creature, first)
        equip(creature, second)
        creature.applyItems()

        scene.events.emit("gamestate", "fighting")
        expect(shields).toHaveLength(2)

        first.removeFrom(creature)
        scene.events.emit("gamestate", "fighting")

        expect(shields).toHaveLength(3)
        expect(scene.events.listenerCount("gamestate")).toBe(1)
    })

    it("a capped Titan stays disarmed until the next battle", () => {
        const { scene } = createScene()
        const roundFlow = { startedRounds: 1 }
        Object.assign(scene, { roundFlow })
        const { creature } = createCreature(scene)
        const titan = createItem(Titanresolve, scene, "titan")
        equip(creature, titan)

        for (let hit = 0; hit < 200 && creature.listenerCount("damage-taken") > 0; hit++) creature.emit("damage-taken", 1)
        expect(creature.listenerCount("damage-taken")).toBe(0)

        creature.applyItems()
        expect(creature.listenerCount("damage-taken")).toBe(0)
        expect(creature.scale).toBe(1.5)
        roundFlow.startedRounds++
        creature.applyItems()
        expect(creature.listenerCount("damage-taken")).toBe(1)
        expect(creature.scale).toBe(1)
    })

    it("an aura keeps a single listener when reapplied and none after it is removed", () => {
        const { scene } = createScene()
        const { creature } = createCreature(scene)
        const caster = { calculateDamage: () => ({ value: 1, crit: false }), abilityPower: 10 }
        const aura = new SmiteAura(caster as never)
        const victim = { takeDamage: vi.fn() }

        creature.addAura(aura)
        for (let refresh = 0; refresh < 10; refresh++) aura.tryApply(creature)

        creature.emit("dealt-damage-crit", victim, 1)
        expect(victim.takeDamage).toHaveBeenCalledTimes(1)

        creature.removeAura(aura)
        creature.emit("dealt-damage-crit", victim, 1)

        expect(victim.takeDamage).toHaveBeenCalledTimes(1)
        expect(creature.listenerCount("dealt-damage-crit")).toBe(0)
    })

    it("a rebuilt trait instance replaces the previous one instead of stacking", () => {
        const { scene } = createScene()
        const { creature, team } = createCreature(scene, "cleric")
        const before = creature.attackDamage

        activeTrait(ClericTrait, "cleric").tryApply(creature as never)
        activeTrait(ClericTrait, "cleric").tryApply(creature as never)
        team.emit("died", {})

        expect(team.listenerCount("died")).toBe(1)
        expect(creature.attackDamage).toBeGreaterThan(before)
        const afterOneDeath = creature.attackDamage

        const previous = activeTrait(ClericTrait, "cleric")
        previous.tryApply(creature as never)
        previous.removeFrom(creature as never)
        team.emit("died", {})

        expect(creature.attackDamage).toBe(afterOneDeath)
        expect(team.listenerCount("died")).toBe(0)
    })

    it("a trait listening to the team releases that team even after the unit changed team", () => {
        const { scene } = createScene()
        const { creature, team } = createCreature(scene, "cleric")
        const trait = activeTrait(ClericTrait, "cleric")
        trait.tryApply(creature as never)

        const otherTeam = new FakeEmitter()
        Object.assign(creature, { team: otherTeam })
        trait.removeFrom(creature as never)

        expect(team.listenerCount("died")).toBe(0)
    })

    it("a new Feral instance stops the threatened visual left by the previous instance", () => {
        const { scene, graphics } = createScene()
        const { creature } = createCreature(scene, "feral")
        Object.assign(creature, { health: 1 })

        activeTrait(FeralTrait, "feral").tryApply(creature as never)
        expect(scene.events.listenerCount("update")).toBe(1)

        activeTrait(FeralTrait, "feral").tryApply(creature as never)
        expect(scene.events.listenerCount("update")).toBe(1)
        expect(graphics.filter((graphic) => graphic.active)).toHaveLength(1)

        creature.destroy()
        expect(scene.events.listenerCount("update")).toBe(0)
        expect(graphics.filter((graphic) => graphic.active)).toHaveLength(0)
    })

    it("a pending revive survives a stat refresh but not the unit going away", () => {
        const { scene } = createScene()
        const { creature } = createCreature(scene, "eater")
        const trait = activeTrait(DeathEaterTrait, "eater")
        trait.tryApply(creature as never)

        creature.emit("died")
        expect(scene.time.pending).toBe(1)

        creature.isRefreshing = true
        trait.tryApply(creature as never)
        creature.isRefreshing = false
        expect(scene.time.pending).toBe(1)

        creature.destroy()
        expect(scene.time.pending).toBe(0)
    })
})

describe("destroying the owner releases everything once", () => {
    it("leaves no modifier listener, timer or scope, keeps third-party listeners and tolerates a second destroy", () => {
        const { scene } = createScene()
        const { creature, team } = createCreature(scene, "cleric")
        const caster = { calculateDamage: () => ({ value: 1, crit: false }), abilityPower: 10 }
        const sceneThirdParty = vi.fn()
        const teamThirdParty = vi.fn()
        scene.events.on("gamestate", sceneThirdParty)
        team.on("died", teamThirdParty)

        equip(creature, createItem(Crownguard, scene, "crown"))
        equip(creature, createItem(Titanresolve, scene, "titan"))
        creature.addAura(new SmiteAura(caster as never))
        activeTrait(ClericTrait, "cleric").tryApply(creature as never)

        creature.destroy()
        expect(() => creature.destroy()).not.toThrow()

        expect(creature.resourceScopes.size).toBe(0)
        expect(scene.events.listenerCount("gamestate")).toBe(1)
        expect(team.listenerCount("died")).toBe(1)

        scene.events.emit("gamestate", "fighting")
        team.emit("died", {})
        expect(sceneThirdParty).toHaveBeenCalledTimes(1)
        expect(teamThirdParty).toHaveBeenCalledTimes(1)
    })
})
