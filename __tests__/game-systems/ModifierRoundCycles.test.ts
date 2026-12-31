import { describe, expect, it, vi } from "vitest"
import { FakeEmitter, FakeScene, FakeSprite } from "../support/fakePhaser"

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
const { Sterak, STERAK_THRESHOLD, STERAK_SHIELD_RATIO } = await import("../../src/game/systems/Items/completed/Sterak")
const { Bloodthirster, BLOODTHIRSTER_THRESHOLD, BLOODTHIRSTER_SHIELD_RATIO } = await import("../../src/game/systems/Items/completed/Bloodthirster")
const { Monster } = await import("../../src/game/creature/monsters/Monster")
const { SorcererTrait } = await import("../../src/game/systems/Traits/SorcererTrait")
const { ResourceScopes } = await import("../../src/game/tools/ResourceScopes")
const { Lifetime } = await import("../../src/game/tools/Lifetime")
const { AvoidanceController } = await import("../../src/game/creature/CreatureSteering")
const { BattleTimer } = await import("../../src/game/systems/BattleTimer")
const { CombatClock } = await import("../../src/game/systems/CombatClock")
const { RNG } = await import("../../src/game/tools/RNG")
const { bindItemSpriteLifecycle } = await import("../../src/game/systems/Items/ItemSpriteLifecycle")

// TraitsRegistry.compTraits logs every rebuild; keep the 100-round output readable.
vi.spyOn(console, "log").mockImplementation(() => {})

let uuidSequence = 0
vi.spyOn(RNG, "uuid").mockImplementation(() => `uuid-${++uuidSequence}`)

type CharacterInstance = InstanceType<typeof Character> & FakeEmitter
type ItemInstance =
    | InstanceType<typeof Crownguard>
    | InstanceType<typeof LichBane>
    | InstanceType<typeof Titanresolve>
    | InstanceType<typeof Sterak>
    | InstanceType<typeof Bloodthirster>

/** Composition with several active traits (Sorcerer, Cleric, Deatheater, Winter) and inactive ones. */
const COMPOSITION = ["melo", "zairon", "jacrost", "arthas"]

const chain = (): Record<string, unknown> => new Proxy({}, { get: (_target, property) => (property === "then" ? undefined : () => chain()) })

function counts(emitter: FakeEmitter) {
    return Object.fromEntries(emitter.eventNames().map((event) => [event, emitter.listenerCount(event)]))
}

function createVictim() {
    return { active: true, health: 1000, manaOnHit: 0, gainMana: () => {}, takeDamage: vi.fn((value: number) => value) }
}

function createTeam(scene: FakeScene) {
    const team = new FakeEmitter() as FakeEmitter & Record<string, unknown>
    const children: CharacterInstance[] = []
    Object.assign(team, {
        // Board placement is outside these flows: without a grid, normalization is a no-op.
        scene: { grid: undefined, time: scene.time, invalidateCharacterCount: () => {} },
        children,
        activeTraits: [],
        augments: new Set(),
        auras: new Set(),
        minions: { clear: () => {} },
        getChildren: () => [...children],
        // The real team flows under test: round reset, stat refresh, trait rebuild and drag cancel.
        reset: PlayerTeam.prototype.reset,
        normalizeBoardPlacements: PlayerTeam.prototype.normalizeBoardPlacements,
        emitArray: PlayerTeam.prototype.emitArray,
        boardChanged: PlayerTeam.prototype.boardChanged,
        cancelDrags: PlayerTeam.prototype.cancelDrags,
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

/**
 * A real Game scene instance whose round methods (`changeState`, `resetFloor`) run untouched; only
 * collaborators outside the modifier flow (grid overlays, shopkeeper glow, enemy team, HUD) are doubles.
 */
function createGame(scene: FakeScene, team: ReturnType<typeof createTeam>) {
    const game = Object.create(Game.prototype) as InstanceType<typeof Game>
    Object.assign(game, {
        state: "idle",
        floor: 1,
        manualGameSpeed: 1,
        fastVictory: false,
        battleTimer: new BattleTimer(),
        combatClock: new CombatClock(),
        battleTimerHud: { update: () => undefined },
        grid: { updateCharacterCount: () => undefined, hideHighlight: () => undefined, hideDropOverlay: () => undefined },
        shopkeeper: { onCharacterDragGlow: () => undefined, hideCharacterCost: () => undefined },
        inventory: [],
        dragFromBoard: new Map(),
        anims: { globalTimeScale: 1 },
        children: { list: [] },
        time: scene.time,
        tweens: scene.tweens,
        physics: scene.physics,
        events: scene.events,
        enemyTeam: { reset: () => undefined },
        playerTeam: team,
    })
    // Equipped items read the same phase as Game, including idle during resetFloor.
    Object.defineProperty(scene, "state", { get: () => game.state })
    return game
}

/** Real Character (stat refresh, traits, items, auras, destroy) without its UI, physics or animations. */
function createCharacter(scene: FakeScene, team: ReturnType<typeof createTeam>, name: string, prototype: object = Character.prototype) {
    const character = Object.create(prototype) as CharacterInstance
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
        conditions: { clear: () => {} },
        resourceScopes: new ResourceScopes(),
        pendingAttackBonuses: new Map(),
        inputListeners: new Lifetime(),
        avoidance: new AvoidanceController(),
        levelBadge: { reset: () => {} },
        dragSession: { cancel: () => {} },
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
    Object.assign(item, { id, scene, name: ItemClass.metadata?.name ?? id, stacks: 0, sprite: chain(), border: chain(), dragSession: { cancel: () => false } })
    return item
}

/** Real Monster (Creature stat refresh, items, augments) on the same doubles as `createCharacter`. */
function createMonster(scene: FakeScene, team: ReturnType<typeof createTeam>, name: string) {
    return createCharacter(scene, team, name, Monster.prototype)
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
    const game = createGame(scene, team)
    // Preparation before the first round, exactly like after a floor is built.
    game.resetFloor()
    return { scene, team, characters, melo, game }
}

type Board = ReturnType<typeof buildBoard>

/**
 * One round through the scene's own entry points: `changeState("fighting")` starts the combat (scene
 * events and EventBus), casts, attacks and damage happen, and `resetFloor()` returns to preparation
 * (`changeState("idle")`, team reset with stat refresh and trait rebuild, battle timer reset).
 */
function playRound({ scene, characters, game }: Board) {
    const victim = createVictim()

    game.changeState("fighting")
    for (const character of characters) character.emit("cast")
    scene.time.advance(1000)
    for (const character of characters) {
        character.onAttackLand("normal", victim as never)
        character.emit("damage-taken", 1)
    }

    game.resetFloor()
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
    it("releases Feral on each real trait rebuild and preserves nonuniform scale", () => {
        const scene = new FakeScene()
        Object.assign(scene.add, { sprite: (x: number, y: number, key: string) => new FakeSprite(scene, x, y, key) })
        const team = createTeam(scene)
        const nala = createCharacter(scene, team, "nala")
        createCharacter(scene, team, "helyna")
        const game = createGame(scene, team)
        game.resetFloor()
        for (let i = 0; i < 5; i++) {
            nala.setScale(1.25, 1.75)
            nala.health = 1
            nala.emit("damage-taken", 0)
            expect(scene.events.listenerCount("postupdate")).toBe(1)
            nala.health = nala.maxHealth
            nala.emit("healed", 0)
            expect(nala.scaleX).toBeCloseTo(1.25)
            expect(nala.scaleY).toBeCloseTo(1.75)
            nala.health = 1
            nala.emit("damage-taken", 0)
            team.resetTraits()
            expect(scene.events.listenerCount("postupdate")).toBe(0)
        }
    })

    it("listeners on creatures, team, scene and EventBus, timers and scopes return to the warm-up level, and each source triggers once per round", () => {
        const board = buildBoard()
        const { scene, team, characters } = board

        const reset = () => characters.forEach((character) => Object.assign(character, { shields: [], extraCasts: 0 }))
        const warmUpVictim = playRound(board)
        const warmUp = snapshot(scene, team, characters)
        const warmUpTriggers = roundTriggers(characters, warmUpVictim)

        let lastVictim = warmUpVictim
        for (let round = 0; round < 100; round++) {
            reset()
            lastVictim = playRound(board)
        }

        expect(snapshot(scene, team, characters)).toEqual(warmUp)
        expect(roundTriggers(characters, lastVictim)).toEqual(warmUpTriggers)
        expect(board.game.state).toBe("idle")
        // One shield per Crown Guard, one extra cast per Sorcerer and one Lich Bane hit per round.
        expect(warmUpTriggers.shields).toEqual([1, 0, 0, 0])
        expect(warmUpTriggers.extraCasts).toEqual([1, 1, 0, 0])
        expect(warmUpTriggers.lichBaneHits).toBe(1)
    })

    it("a trait that leaves the composition stops acting on the remaining units", () => {
        const board = buildBoard()
        const { scene, team, characters } = board
        playRound(board)
        const zairon = characters[1]
        const jacrost = characters[2]
        expect(zairon.resourceScopes.has("trait:Deatheater")).toBe(true)

        // arthas leaves the board: Deatheater and Winter fall below their first stage.
        team.children.splice(3, 1)
        board.game.resetFloor()

        zairon.emit("died")
        expect(scene.time.pending).toBe(0)
        expect(zairon.resourceScopes.has("trait:Deatheater")).toBe(false)
        expect(jacrost.tryCrit).toBe(Character.prototype.tryCrit)
    })

    it("tearing the floor down leaves no functional reference to the previous units", () => {
        const sceneBaseline = { eventBus: counts(EventBus as unknown as FakeEmitter) }
        const board = buildBoard()
        const { scene, team, characters } = board
        for (let round = 0; round < 5; round++) playRound(board)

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

    it("two casts arm each copy once and destroying one source removes its pending and future hits", () => {
        const { unit, first } = twoCopies()
        const sprite = new FakeEmitter()
        Object.assign(first, { sprite })
        first.reapply(unit)
        const victim = createVictim()
        unit.emit("cast")
        unit.emit("cast")
        unit.onAttackLand("normal", victim as never)
        expect(lichHits(victim)).toBe(2)
        unit.emit("cast")
        sprite.emit("destroy")
        expect(unit.pendingAttackBonuses.size).toBe(1)
        unit.emit("cast")
        unit.onAttackLand("normal", victim as never)
        expect(lichHits(victim)).toBe(3)
        expect(sprite.listenerCount("destroy")).toBe(0)
    })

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

describe("low health shields trigger once per combat", () => {
    type Unit = ReturnType<typeof createCharacter>

    /** Several hits while the holder stays below `threshold`, like a unit being focused. */
    function focus(unit: Unit, threshold: number, hits = 5) {
        for (let hit = 0; hit < hits; hit++) {
            unit.health = unit.maxHealth * threshold * 0.5
            unit.emit("damage-taken", 1)
        }
    }

    function holder(kind: "character" | "monster", ...items: Array<(scene: FakeScene, id: string) => ItemInstance>) {
        const scene = new FakeScene()
        const team = createTeam(scene)
        const unit = kind === "character" ? createCharacter(scene, team, "melo") : createMonster(scene, team, "goblin")
        const equipped = items.map((create, index) => {
            const item = create(scene, `item-${index}`)
            equip(unit, item)
            return item
        })
        unit.refreshStats()
        return { scene, team, unit, equipped }
    }

    const sterak = (scene: FakeScene, id: string) => createItem(Sterak, scene, id)
    const bloodthirster = (scene: FakeScene, id: string) => createItem(Bloodthirster, scene, id)

    it.each(["character", "monster"] as const)("Sterak on a %s shields once per combat and again in the next combat", (kind) => {
        const { unit } = holder(kind, sterak)
        const listeners = unit.listenerCount("damage-taken")

        // Above the threshold nothing happens.
        unit.health = unit.maxHealth
        unit.emit("damage-taken", 1)
        expect(unit.shields).toEqual([])

        focus(unit, STERAK_THRESHOLD)
        expect(unit.shields).toHaveLength(1)
        expect(unit.shields[0]).toBeCloseTo(unit.maxHealth * STERAK_SHIELD_RATIO)
        // The trigger leaves no listener behind once it fired.
        expect(unit.listenerCount("damage-taken")).toBe(listeners - 1)

        for (let round = 0; round < 100; round++) {
            unit.shields.length = 0
            // Round reset: the stat refresh arms a fresh trigger.
            unit.refreshStats()
            expect(unit.listenerCount("damage-taken")).toBe(listeners)
            focus(unit, STERAK_THRESHOLD)
            expect(unit.shields).toHaveLength(1)
        }
    })

    it("Bloodthirster shields once per combat, only at its threshold and sized by its ratio", () => {
        const { unit } = holder("character", bloodthirster)

        // A hit that leaves the holder just above the threshold grants nothing.
        unit.health = unit.maxHealth * (BLOODTHIRSTER_THRESHOLD + (1 - BLOODTHIRSTER_THRESHOLD) / 2)
        unit.emit("damage-taken", 1)
        unit.health = unit.maxHealth * BLOODTHIRSTER_THRESHOLD * 1.01
        unit.emit("damage-taken", 1)
        expect(unit.shields).toEqual([])

        // A hit that leaves the holder exactly at the threshold grants the shield.
        unit.health = unit.maxHealth * BLOODTHIRSTER_THRESHOLD
        unit.emit("damage-taken", 1)
        expect(unit.shields).toHaveLength(1)
        expect(unit.shields[0]).toBeCloseTo(unit.maxHealth * BLOODTHIRSTER_SHIELD_RATIO)

        focus(unit, BLOODTHIRSTER_THRESHOLD)
        expect(unit.shields).toHaveLength(1)

        unit.refreshStats()
        focus(unit, BLOODTHIRSTER_THRESHOLD)
        expect(unit.shields).toHaveLength(2)
    })

    it("two Sterak copies trigger once each, and unequipping one keeps the other armed", () => {
        const both = holder("character", sterak, sterak)
        focus(both.unit, STERAK_THRESHOLD)
        expect(both.unit.shields).toHaveLength(2)

        const single = holder("character", sterak, sterak)
        single.unit.detachItem(single.equipped[0])
        focus(single.unit, STERAK_THRESHOLD)
        expect(single.unit.shields).toHaveLength(1)
    })

    it("a character through the scene round flow gets a single Sterak shield per combat", () => {
        const scene = new FakeScene()
        const team = createTeam(scene)
        const unit = createCharacter(scene, team, "melo")
        equip(unit, createItem(Sterak, scene, "sterak"))
        const game = createGame(scene, team)
        game.resetFloor()

        for (let round = 0; round < 3; round++) {
            unit.shields.length = 0
            game.changeState("fighting")
            focus(unit, STERAK_THRESHOLD)
            expect(unit.shields).toHaveLength(1)
            game.resetFloor()
        }
    })

    it("unequipping before the trigger leaves no listener and no shield", () => {
        const { unit, equipped } = holder("monster", sterak)
        const before = unit.listenerCount("damage-taken")
        unit.detachItem(equipped[0])

        expect(unit.listenerCount("damage-taken")).toBe(before - 1)
        focus(unit, STERAK_THRESHOLD)
        expect(unit.shields).toEqual([])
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

    it.each([true, false])("only a successful Sorcerer recast rearms Lich Bane, without scheduling another cast (success=%s)", success => {
        const { scene, unit } = sorcerer()
        equip(unit, createItem(LichBane, scene, "lich"))
        unit.refreshStats()
        const victim = createVictim()
        vi.spyOn(unit, "castAbility").mockReturnValue(success)
        unit.emit("cast")
        unit.onAttackLand("normal", victim as never)
        expect(unit.pendingAttackBonuses.size).toBe(0)
        scene.time.advance(1000)
        expect(unit.castAbility).toHaveBeenCalledOnce()
        expect(scene.time.pending).toBe(0)
        unit.onAttackLand("normal", victim as never)
        expect(victim.takeDamage.mock.calls.filter(call => call[5] === "Lich Bane")).toHaveLength(success ? 2 : 1)
    })

    it("drops an extra cast due during freeze without replaying it later", () => {
        const { scene, unit } = sorcerer()
        unit.emit("cast")
        Object.assign(unit, { frozen: true })
        scene.time.advance(1000)
        Object.assign(unit, { frozen: false })
        scene.time.advance(1000)
        expect(unit.extraCasts).toBe(0)
    })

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
            playerTeam: { bench: { clear: () => order.push("bench") }, store: { shuffleInitial: () => order.push("store") } },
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
