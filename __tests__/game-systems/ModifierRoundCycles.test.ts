import { describe, expect, it, vi } from "vitest"
import { FakeEmitter, FakeScene } from "../support/fakePhaser"

vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
// Visual and status feedback is outside these flows: inert stand-ins.
vi.mock("../../src/game/fx/SoulParticles", () => ({ SoulParticles: class {} }))
vi.mock("../../src/game/fx/DeathSkullFx", () => ({ DeathSkullFx: class {} }))
vi.mock("../../src/game/objects/StatusEffect/Freeze", () => ({ Freeze: class { start() {} } }))
vi.mock("../../src/game/tools/Encounter", () => ({ generateEncounter: () => ({ monsters: [], isBoss: false }) }))

// The creature, item and monster registries import each other; load them in an order that resolves the cycles.
await import("../../src/game/creature/classes/Banguela")
await import("../../src/game/systems/Items/ItemRegistry")
await import("../../src/game/creature/monsters/MonsterRegistry")
const { EventBus } = await import("../../src/game/tools/EventBus")
const { Game } = await import("../../src/game/scenes/Game")
const { Character } = await import("../../src/game/creature/character/Character")
const { CreatureGroup } = await import("../../src/game/creature/CreatureGroup")
const { PlayerTeam } = await import("../../src/game/creature/character/PlayerTeam")
const { Crownguard } = await import("../../src/game/systems/Items/completed/Crownguard")
const { LichBane } = await import("../../src/game/systems/Items/artifact/LichBane")
const { Titanresolve } = await import("../../src/game/systems/Items/completed/Titanresolve")
const { SorcererTrait } = await import("../../src/game/systems/Traits/SorcererTrait")
const { ResourceScopes } = await import("../../src/game/tools/ResourceScopes")
const { Lifetime } = await import("../../src/game/tools/Lifetime")
const { RNG } = await import("../../src/game/tools/RNG")
const { bindItemSpriteLifecycle } = await import("../../src/game/systems/Items/ItemSpriteLifecycle")

// TraitsRegistry.compTraits logs every rebuild; keep the 100-round output readable.
vi.spyOn(console, "log").mockImplementation(() => {})

let uuidSequence = 0
vi.spyOn(RNG, "uuid").mockImplementation(() => `uuid-${++uuidSequence}`)

type CharacterInstance = InstanceType<typeof Character> & FakeEmitter
type ItemInstance = InstanceType<typeof Crownguard> | InstanceType<typeof LichBane> | InstanceType<typeof Titanresolve>

/** Composition with several active traits (Sorcerer, Cleric, Deatheater, Winter) and inactive ones. */
const COMPOSITION = ["melo", "zairon", "jacrost", "arthas"]

const chain = (): Record<string, unknown> => new Proxy({}, { get: (_target, property) => (property === "then" ? undefined : () => chain()) })

function counts(emitter: FakeEmitter) {
    return Object.fromEntries(emitter.eventNames().map((event) => [event, emitter.listenerCount(event)]))
}

function createVictim() {
    return { active: true, manaOnHit: 0, gainMana: () => {}, takeDamage: vi.fn((value: number) => value) }
}

function createTeam(scene: FakeScene) {
    const team = new FakeEmitter() as FakeEmitter & Record<string, unknown>
    const children: CharacterInstance[] = []
    Object.assign(team, {
        scene,
        children,
        activeTraits: [],
        augments: new Set(),
        auras: new Set(),
        minions: { clear: () => {} },
        getChildren: () => [...children],
        // The real team flows under test: round reset, stat refresh and trait rebuild.
        reset: CreatureGroup.prototype.reset,
        refreshAllStats: CreatureGroup.prototype.refreshAllStats,
        resetTraits: PlayerTeam.prototype.resetTraits,
    })
    return team as FakeEmitter & {
        children: CharacterInstance[]
        activeTraits: unknown[]
        reset(): void
        resetTraits(): void
    }
}

/** Real Character (stat refresh, traits, items, auras, destroy) without its UI, physics or animations. */
function createCharacter(scene: FakeScene, team: ReturnType<typeof createTeam>, name: string) {
    const character = Object.create(Character.prototype) as CharacterInstance
    const base = {
        baseMaxHealth: 100,
        baseAttackDamage: 10,
        baseAttackRange: 1,
        baseAbilityPower: 10,
        baseMaxMana: 100,
        baseManaPerSecond: 1,
        baseManaPerAttack: 1,
        baseArmor: 0,
        baseCritChance: 0,
        baseCritDamageMultiplier: 1,
        baseLifesteal: 0,
        baseManaOnHit: 0,
        baseAttackSpeed: 1,
        baseSpeed: 1,
        baseScale: 1,
    }
    Object.assign(character, base, {
        scene,
        team,
        name,
        id: `${name}-id`,
        active: true,
        level: 1,
        boardX: 0,
        boardY: 0,
        maxEnergy: 100,
        minDamageMultiplier: 1,
        maxDamageMultiplier: 1,
        items: new Set(),
        auras: new Set(),
        buffs: new Set(),
        statusEffects: new Set(),
        conditionsValues: new Map(),
        resourceScopes: new ResourceScopes(),
        pendingAttackBonuses: new Map(),
        inputListeners: new Lifetime(),
        levelBadge: { reset: () => {} },
        shields: [] as number[],
        extraCasts: 0,
        gainShield(this: { shields: number[] }, value: number) {
            this.shields.push(value)
        },
        castAbility(this: { extraCasts: number }) {
            this.extraCasts += 1
        },
        gainMana: () => {},
        resetUi: () => {},
        destroyUi: () => {},
        updateFacingDirection: () => {},
        stopMoving: () => {},
        idle: () => {},
        revive: () => {},
        removeFromEnemyTarget: () => {},
        teleportTo: () => {},
    })
    team.children.push(character)
    return character as CharacterInstance & { shields: number[]; extraCasts: number }
}

function createItem<T extends ItemInstance>(ItemClass: { prototype: T; metadata?: { name: string } }, scene: FakeScene, id: string): T {
    const item = Object.create(ItemClass.prototype) as T
    Object.assign(item, { id, scene, name: ItemClass.metadata?.name ?? id, stacks: 0, sprite: chain(), border: chain() })
    return item
}

function equip(character: CharacterInstance, item: ItemInstance) {
    character.items.add(item)
    item.user = character
}

function buildBoard() {
    const scene = new FakeScene()
    const team = createTeam(scene)
    const characters = COMPOSITION.map((name) => createCharacter(scene, team, name))
    const [melo] = characters
    equip(melo, createItem(Crownguard, scene, "crown"))
    equip(melo, createItem(LichBane, scene, "lich"))
    equip(melo, createItem(Titanresolve, scene, "titan"))
    return { scene, team, characters, melo }
}

/** One round through the normal entry points: board reset, combat start, casts, attacks, combat end. */
function playRound(scene: FakeScene, team: ReturnType<typeof createTeam>, characters: CharacterInstance[]) {
    const victim = createVictim()
    team.resetTraits()
    team.reset()

    scene.state = "fighting"
    scene.events.emit("gamestate", "fighting")
    EventBus.emit("gamestate", "fighting")

    for (const character of characters) character.emit("cast")
    scene.time.advance(1000)
    for (const character of characters) {
        character.onAttackLand("normal", victim as never)
        character.emit("damage-taken", 1)
    }

    scene.state = "idle"
    scene.events.emit("gamestate", "idle")
    EventBus.emit("gamestate", "idle")
    return victim
}

function snapshot(scene: FakeScene, team: FakeEmitter, characters: CharacterInstance[]) {
    return {
        characters: characters.map((character) => counts(character)),
        scopes: characters.map((character) => character.resourceScopes.keys().sort()),
        armedBonuses: characters.map((character) => character.pendingAttackBonuses.size),
        team: counts(team),
        scene: counts(scene.events),
        eventBus: counts(EventBus as unknown as FakeEmitter),
        timers: scene.time.pending,
    }
}

function roundTriggers(characters: Array<CharacterInstance & { shields: number[]; extraCasts: number }>, victim: ReturnType<typeof createVictim>) {
    return {
        shields: characters.map((character) => character.shields.length),
        extraCasts: characters.map((character) => character.extraCasts),
        lichBaneHits: victim.takeDamage.mock.calls.filter((call) => call[5] === "Lich Bane").length,
    }
}

describe("fixed composition and equipment over 100 rounds", () => {
    it("listeners on creatures, team, scene and EventBus, timers and scopes return to the warm-up level, and each source triggers once per round", () => {
        const { scene, team, characters } = buildBoard()

        const reset = () => characters.forEach((character) => Object.assign(character, { shields: [], extraCasts: 0 }))
        const warmUpVictim = playRound(scene, team, characters)
        const warmUp = snapshot(scene, team, characters)
        const warmUpTriggers = roundTriggers(characters, warmUpVictim)

        let lastVictim = warmUpVictim
        for (let round = 0; round < 100; round++) {
            reset()
            lastVictim = playRound(scene, team, characters)
        }

        expect(snapshot(scene, team, characters)).toEqual(warmUp)
        expect(roundTriggers(characters, lastVictim)).toEqual(warmUpTriggers)
        // One shield per Crown Guard, one extra cast per Sorcerer and one Lich Bane hit per round.
        expect(warmUpTriggers.shields).toEqual([1, 0, 0, 0])
        expect(warmUpTriggers.extraCasts).toEqual([1, 1, 0, 0])
        expect(warmUpTriggers.lichBaneHits).toBe(1)
    })

    it("a trait that leaves the composition stops acting on the remaining units", () => {
        const { scene, team, characters } = buildBoard()
        playRound(scene, team, characters)
        const zairon = characters[1]
        const jacrost = characters[2]
        expect(zairon.resourceScopes.has("trait:Deatheater")).toBe(true)

        // arthas leaves the board: Deatheater and Winter fall below their first stage.
        team.children.splice(3, 1)
        team.resetTraits()

        zairon.emit("died")
        expect(scene.time.pending).toBe(0)
        expect(zairon.resourceScopes.has("trait:Deatheater")).toBe(false)
        expect(jacrost.tryCrit).toBe(Character.prototype.tryCrit)
    })

    it("restarting the run leaves no functional reference to the previous units", () => {
        const sceneBaseline = { eventBus: counts(EventBus as unknown as FakeEmitter) }
        const { scene, team, characters } = buildBoard()
        for (let round = 0; round < 5; round++) playRound(scene, team, characters)

        // A sorcerer cast and a revive are still pending when the floor is torn down.
        characters[1].emit("cast")
        characters[1].emit("died")
        expect(scene.time.pending).toBeGreaterThan(0)

        for (const character of characters) {
            Object.assign(character, { shields: [], extraCasts: 0 })
            character.destroy(true)
            expect(() => character.destroy(true)).not.toThrow()
        }

        expect(counts(scene.events)).toEqual({})
        expect(counts(team)).toEqual({})
        expect(counts(EventBus as unknown as FakeEmitter)).toEqual(sceneBaseline.eventBus)
        expect(scene.time.pending).toBe(0)

        scene.events.emit("gamestate", "fighting")
        EventBus.emit("gamestate", "fighting")
        team.emit("died", {})
        scene.time.advance(1000)

        expect(characters.map((character) => character.shields.length)).toEqual([0, 0, 0, 0])
        expect(characters.map((character) => character.extraCasts)).toEqual([0, 0, 0, 0])
    })
})

describe("Lich Bane copies arm their own bonus", () => {
    function twoCopies() {
        const scene = new FakeScene()
        const team = createTeam(scene)
        const unit = createCharacter(scene, team, "melo")
        const first = createItem(LichBane, scene, "lich-a")
        const second = createItem(LichBane, scene, "lich-b")
        equip(unit, first)
        equip(unit, second)
        unit.refreshStats()
        return { unit, first, second }
    }

    const lichHits = (victim: ReturnType<typeof createVictim>) => victim.takeDamage.mock.calls.filter((call) => call[5] === "Lich Bane").length

    it("a stat refresh with both procs pending disarms both, and the attack stays a plain attack", () => {
        const { unit } = twoCopies()
        unit.emit("cast")
        expect(unit.pendingAttackBonuses.size).toBe(2)

        unit.refreshStats()
        const victim = createVictim()
        unit.onAttackLand("normal", victim as never)
        unit.onAttackLand("normal", victim as never)

        expect(lichHits(victim)).toBe(0)
        expect(unit.onAttackLand).toBe(Character.prototype.onAttackLand)
    })

    it("unequipping one copy with both pending keeps only the other copy's single bonus", () => {
        const { unit, first } = twoCopies()
        unit.emit("cast")

        unit.detachItem(first)
        const victim = createVictim()
        unit.onAttackLand("normal", victim as never)
        unit.onAttackLand("normal", victim as never)

        expect(lichHits(victim)).toBe(1)

        unit.emit("cast")
        unit.onAttackLand("normal", victim as never)
        expect(lichHits(victim)).toBe(2)
    })
})

describe("Sorcerer extra cast belongs to the application that scheduled it", () => {
    function sorcerer() {
        const scene = new FakeScene()
        const team = createTeam(scene)
        const unit = createCharacter(scene, team, "melo")
        const trait = new SorcererTrait(["melo"])
        trait.activeStage = Math.min(...trait.stages.keys())
        trait.tryApply(unit)
        return { scene, unit, trait }
    }

    it("a pending extra cast is cancelled when the trait is removed", () => {
        const { scene, unit, trait } = sorcerer()
        unit.emit("cast")
        expect(scene.time.pending).toBe(1)

        trait.removeFrom(unit)
        scene.time.advance(1000)

        expect(unit.extraCasts).toBe(0)
        expect(scene.time.pending).toBe(0)
    })

    it("runs once per cast while the trait stays applied, without keeping fired timers", () => {
        const { scene, unit, trait } = sorcerer()
        for (let cast = 0; cast < 3; cast++) {
            unit.emit("cast")
            scene.time.advance(1000)
        }

        expect(unit.extraCasts).toBe(3)
        trait.removeFrom(unit)
        expect(scene.time.pending).toBe(0)
    })
})

describe("run restart order", () => {
    it("only objects of the finished run react to the scene teardown", () => {
        const order: string[] = []
        const events = new FakeEmitter()
        const previousRun = Object.assign(new FakeEmitter(), { destroyed: false, destroy() { this.destroyed = true; this.emit("destroy") } })
        const nextRun = Object.assign(new FakeEmitter(), { destroyed: false, destroy() { this.destroyed = true; this.emit("destroy") } })
        bindItemSpriteLifecycle(previousRun, events)

        const game = Object.create(Game.prototype) as InstanceType<typeof Game>
        Object.assign(game, {
            events,
            saveRecord: () => order.push("saveRecord"),
            resetProgress: () => order.push("resetProgress"),
            clearFloor: () => order.push("clearFloor"),
            buildFloor: () => {
                order.push("buildFloor")
                bindItemSpriteLifecycle(nextRun, events)
            },
            playerTeam: { bench: { clear: () => order.push("bench") }, store: { shuffle: () => order.push("store") } },
        })
        events.on("gameover", () => order.push("teardown"))
        const onUiGameOver = () => order.push("ui")
        EventBus.on("gameover", onUiGameOver)

        game.gameOver(false)
        EventBus.off("gameover", onUiGameOver)

        expect(order).toEqual(["resetProgress", "clearFloor", "teardown", "buildFloor", "bench", "store", "ui"])
        expect(previousRun.destroyed).toBe(true)
        expect(nextRun.destroyed).toBe(false)
        expect(events.listenerCount("gameover")).toBe(2)
    })
})
