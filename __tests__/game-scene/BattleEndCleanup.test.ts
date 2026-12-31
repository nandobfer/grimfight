import { beforeEach, describe, expect, it, vi } from "vitest"
import { FakeGroup, FakeScene, FakeSprite } from "../support/fakePhaser"
import { installChainScene } from "../support/chainScene"

vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
// Floor generation is outside this flow; the next floor is built empty so the round resolution runs for real.
vi.mock("../../src/game/tools/Encounter", () => ({ generateEncounter: () => ({ monsters: [], isBoss: false }) }))

// The creature, item and monster registries import each other; load them in an order that resolves the cycles.
await import("../../src/game/creature/classes/Banguela")
await import("../../src/game/systems/Items/ItemRegistry")
await import("../../src/game/creature/monsters/MonsterRegistry")
const { EventBus } = await import("../../src/game/tools/EventBus")
const { Game } = await import("../../src/game/scenes/Game")
const { CreatureStatus } = await import("../../src/game/creature/components/CreatureStatus")
const { CreatureCombat } = await import("../../src/game/creature/components/CreatureCombat")
const { Condition } = await import("../../src/game/objects/StatusEffect/Condition")
const { ConditionLedger } = await import("../../src/game/objects/StatusEffect/ConditionLedger")
const { Dot } = await import("../../src/game/objects/StatusEffect/Dot")
const { Hot } = await import("../../src/game/objects/StatusEffect/Hot")
const { BattleTimer } = await import("../../src/game/systems/BattleTimer")
const { ChainLightningFx } = await import("../../src/game/fx/ChainLightningFx")
const { Arthas } = await import("../../src/game/creature/classes/Arthas")
const { FrostStrike } = await import("../../src/game/fx/FrostStrike")
const { FreezingNovaFx } = await import("../../src/game/fx/FreezingNovaFx")
const { CrossbowMuzzleFlash } = await import("../../src/game/fx/CrossbowMuzzleFlash")
const { Arrow } = await import("../../src/game/objects/Projectile/Arrow")
const { vaniaVisuals } = await import("../../src/game/fx/visual/EffectVisualRegistry")
const { ProtectiveFrostFx } = await import("../../src/game/fx/ProtectiveFrostFx")

const FRAME_MS = 16
/** Scenario timings (fixtures, not game balance), derived from the frame step. */
const TICK_MS = FRAME_MS * 4
const EFFECT_MS = TICK_MS * 20

type Ending = "victory" | "defeat" | "game over" | "restart"

/** Combat unit that owns status effects exactly like a Creature, using the creature's own expiry path (`CreatureStatus`). */
class Unit extends FakeSprite {
    frozen = false
    shield = 0
    statusEffects = new Set<InstanceType<typeof Dot>>()
    conditions = new ConditionLedger()
    damage: number[] = []
    healing: number[] = []
    shields: number[] = []
    private readonly status = new CreatureStatus(this as never)

    expireStatusEffects() {
        this.status.expireAll()
    }

    constructor(scene: FakeScene) {
        super(scene)
    }
    takeDamage(value: number) {
        this.damage.push(value)
        return value
    }
    heal(value: number) {
        this.healing.push(value)
    }
    gainShield(value: number) {
        this.shield += value
        this.shields.push(value)
    }
    calculateDamage(value: number) {
        return { value, crit: false }
    }
    /** Life listeners beyond the one its group keeps to drop it on destroy. */
    get lifeListeners() {
        return this.listenerCount("died") + this.listenerCount("destroy") - this.groupListeners
    }
    groupListeners = 0
    get touched() {
        return this.damage.length + this.healing.length + this.shields.length
    }
}

function createTeam() {
    const team = new FakeGroup()
    team.minions = new FakeGroup()
    return team
}

/**
 * A real Game instance (prototype and round-resolution methods untouched) wired to the fake scene systems.
 * Only collaborators outside the battle ending are doubles: rewards, persistence, records and the run reset.
 */
function createGame(scene: FakeScene, units: { player: Unit; enemy: Unit; summon: Unit }) {
    const game = Object.create(Game.prototype) as InstanceType<typeof Game>
    const players = createTeam()
    const enemies = createTeam()
    players.add(units.player)
    players.minions!.add(units.summon)
    enemies.add(units.enemy)
    for (const unit of Object.values(units)) unit.groupListeners = unit.listenerCount("destroy")

    let outcome: "victory" | "defeat" = "victory"
    const enemyTeam = Object.assign(enemies, {
        augments: new Map(),
        isWiped: () => outcome === "victory",
        reset: vi.fn(),
        getChildren: (withMinions = false) => [...enemies.children, ...(withMinions ? enemies.minions!.children : [])],
    })
    const playerTeam = Object.assign(players, {
        augments: new Map(),
        isWiped: () => outcome === "defeat",
        reset: vi.fn(),
        grantFloorReward: vi.fn(),
        grantDefeatConsolation: vi.fn(),
        bench: { clear: vi.fn() },
        store: { shuffleInitial: vi.fn() },
        damageChart: { flush: vi.fn(), reset: vi.fn() },
        getChildren: (withMinions = false) => [...players.children, ...(withMinions ? players.minions!.children : [])],
    })

    Object.assign(game, {
        state: "fighting",
        floor: 2,
        playerLives: 3,
        endingRound: false,
        fastVictory: false,
        manualGameSpeed: 1,
        combatClock: scene.combatClock,
        soakSession: {},
        claimedItemChoiceFloors: new Set<number>(),
        battleTimer: new BattleTimer(),
        battleTimerHud: { update: () => undefined },
        grid: { updateCharacterCount: () => undefined },
        anims: { globalTimeScale: 1 },
        children: { list: [] },
        time: scene.time,
        tweens: scene.tweens,
        physics: scene.physics,
        events: scene.events,
        perRoundFx: scene.perRoundFx,
        particleBursts: { hideImpacts: vi.fn(), dispose: vi.fn(), setSmokeSpeed: vi.fn() },
        projectiles: scene.projectiles,
        enemyTeam,
        playerTeam,
        saveProgress: vi.fn(),
        saveRecord: vi.fn(),
        resetProgress: vi.fn(),
    })

    const end = (ending: Ending) => {
        if (ending === "restart") {
            // Debug menu reset: the run restarts straight from the battle.
            game.gameOver(false)
            return
        }
        outcome = ending === "victory" ? "victory" : "defeat"
        if (ending === "game over") game.playerLives = 1
        // Real path used by Creature.wipeCheck: finishRound -> endRoundSoon -> finishRoundNow.
        game.finishRound()
        scene.frame(FRAME_MS)
    }

    return { game, end }
}

function createScenario() {
    const scene = new FakeScene()
    const units = { player: new Unit(scene), enemy: new Unit(scene), summon: new Unit(scene) }
    const caster = new Unit(scene)
    const { game, end } = createGame(scene, units)
    const baseline = scene.snapshot()
    const gameStateListeners = EventBus.listenerCount("gamestate")
    return { scene, units, caster, game, end, baseline, gameStateListeners }
}

const frozenFx = () => ({ cleanup: vi.fn() })

/** Puts on the units everything a battle can leave behind: DOT, HOT, stacked freezes with FX, a timer, FX and a projectile. */
function armBattle(scenario: ReturnType<typeof createScenario>) {
    const { scene, units, caster, game } = scenario
    const fxs: { cleanup: ReturnType<typeof vi.fn> }[] = []

    for (const unit of [units.player, units.enemy, units.summon]) {
        new Dot({ abilityName: "Scenario", damageType: "poison", duration: EFFECT_MS, target: unit as never, tickDamage: 1, tickRate: TICK_MS, user: caster as never }).start()
        new Hot({ abilityName: "Scenario", duration: EFFECT_MS, target: unit as never, user: caster as never, value: 1, tickRate: TICK_MS, valueType: "perTick" }).start()
        for (const duration of [EFFECT_MS, EFFECT_MS / 2]) {
            const fx = frozenFx()
            fxs.push(fx)
            new Condition({ target: unit as never, user: caster as never, duration, attributes: ["frozen"], values: [true], renderFx: () => fx as never }).start()
        }
    }

    const timerCallback = vi.fn(() => {
        units.player.takeDamage(1)
        units.player.heal(1)
        units.player.gainShield(1)
    })
    game.scheduleRoundCall(EFFECT_MS / 2, timerCallback)
    Object.assign(scene, { onHitFx: Game.prototype.onHitFx })
    installChainScene(scene)
    Object.assign(scene, { arena: { x: 400, y: 300, width: 800, height: 600 } })
    new FreezingNovaFx(scene as never, 0, 0, 1)
    new ProtectiveFrostFx(scene as never, 100, () => {}).update(.3, .5)
    const shooter = Object.assign(caster, { getEnemyTeam: () => game.enemyTeam })
    for (const silver of [false, true]) {
        new CrossbowMuzzleFlash(scene as never, 20, 30, 0, 2, silver)
        new Arrow(scene as never, 0, 0, shooter as never, "basic", silver ? vaniaVisuals.bolt : undefined).fireAtAngle(0)
    }
    new ChainLightningFx(scene as never, { x: 0, y: 0 }, [{ x: 40, y: 40 }])
    Game.prototype.onHitFx.call(scene as never, "lightning", 40, 40)
    Game.prototype.onHitFx.call(scene as never, "holy", 40, 40)

    return { fxs, timerCallback }
}

function runFrames(scene: FakeScene, units: Unit[], ms: number) {
    for (let elapsed = 0; elapsed < ms; elapsed += FRAME_MS) {
        scene.frame(FRAME_MS)
        for (const unit of units) for (const effect of [...unit.statusEffects]) effect.update(FRAME_MS)
    }
}

function expectNoLeftovers(scenario: ReturnType<typeof createScenario>, armed: ReturnType<typeof armBattle>) {
    const { scene, units, game, baseline, gameStateListeners } = scenario
    const living = [units.player, units.summon]

    for (const unit of living) {
        expect(unit.statusEffects.size).toBe(0)
        expect(unit.conditions.size).toBe(0)
        expect(unit.frozen).toBe(false)
        expect(unit.lifeListeners).toBe(0)
    }
    for (const fx of armed.fxs) expect(fx.cleanup).toHaveBeenCalledTimes(1)
    expect(scene.snapshot()).toEqual(baseline)
    expect(scene.perRoundFx.children.size).toBe(0)
    expect(game.particleBursts?.hideImpacts).toHaveBeenCalled()
    expect(scene.projectiles.children.size).toBe(0)
    expect(EventBus.listenerCount("gamestate")).toBe(gameStateListeners)

    // The next battle starts: nothing from the previous one damages, heals, shields or fires.
    const touched = living.map((unit) => unit.touched)
    game.state = "fighting"
    runFrames(scene, living, EFFECT_MS * 2)
    expect(living.map((unit) => unit.touched)).toEqual(touched)
    expect(armed.timerCallback).not.toHaveBeenCalled()
}

beforeEach(() => {
    EventBus.removeAllListeners("gamestate")
})

describe("Battle endings release every round resource", () => {
    it("cancels Arthas' pending second cut when the round ends", () => {
        const { scene, game, units, end, baseline } = createScenario()
        const target = Object.assign(units.enemy, { team: game.enemyTeam })
        Arthas.prototype.castAbility.call({ scene: game, target, castsCount: 0, attackDamage: 10, abilityPower: 10 } as never)
        expect(scene.snapshot().colliders).toBe(2)
        end("victory")
        scene.frame(1000)
        expect([...scene.displayList].filter(item => item instanceof FrostStrike)).toHaveLength(1)
        expect(scene.snapshot()).toEqual(baseline)
    })

    it.each(["victory", "defeat", "game over", "restart"] as const)("after a %s", (ending) => {
        const scenario = createScenario()
        const armed = armBattle(scenario)
        runFrames(scenario.scene, [scenario.units.player, scenario.units.summon], TICK_MS * 2)

        scenario.end(ending)

        if (ending === "game over" || ending === "restart") expect(scenario.game.saveRecord).toHaveBeenCalledTimes(ending === "game over" ? 1 : 0)
        expect(scenario.game.state).toBe("idle")
        expectNoLeftovers(scenario, armed)
    })

    it.each(["victory", "defeat"] as const)("after a %s reached in overtime", (ending) => {
        const scenario = createScenario()
        const armed = armBattle(scenario)
        const { game, scene, units } = scenario
        game.battleTimer.start()
        while (!game.battleTimer.isExpired) game.battleTimer.tick(FRAME_MS * 60)
        runFrames(scene, [units.player, units.summon], TICK_MS * 2)

        scenario.end(ending)

        expect(game.fastVictory).toBe(false)
        expectNoLeftovers(scenario, armed)
    })

    it("ends the target's effects on its death while the battle goes on", () => {
        const scenario = createScenario()
        const armed = armBattle(scenario)
        const { units, scene } = scenario

        units.player.emit("died")
        const touched = units.player.touched
        runFrames(scene, [units.player], EFFECT_MS)

        expect(units.player.statusEffects.size).toBe(0)
        expect(units.player.frozen).toBe(false)
        // only the battle's own timer (still running: the battle goes on) may touch the unit after its death
        expect(units.player.touched - touched).toBe(armed.timerCallback.mock.calls.length * 3)
        expect(units.player.lifeListeners).toBe(0)
        expect(armed.fxs.filter((fx) => fx.cleanup.mock.calls.length > 0)).toHaveLength(2)
    })

    it("keeps an effect alive after its caster dies until its own expiry, and ends it with the battle", () => {
        const scenario = createScenario()
        const { units, caster, scene } = scenario
        const dot = new Dot({ abilityName: "Scenario", damageType: "poison", duration: EFFECT_MS, target: units.player as never, tickDamage: 1, tickRate: TICK_MS, user: caster as never })
        dot.start()

        caster.emit("died")
        runFrames(scene, [units.player], EFFECT_MS / 2)
        expect(dot.isActive).toBe(true)
        const ticks = units.player.damage.length
        expect(ticks).toBeGreaterThan(0)

        scenario.end("victory")
        expect(dot.isActive).toBe(false)
        runFrames(scene, [units.player], EFFECT_MS)
        expect(units.player.damage.length).toBe(ticks)
    })

    it("leaves no residue after alternating victories and defeats", () => {
        const scenario = createScenario()
        const { scene, units, baseline, gameStateListeners } = scenario
        const endings: Ending[] = ["victory", "defeat", "victory", "defeat"]

        for (const ending of endings) {
            scenario.game.state = "fighting"
            const armed = armBattle(scenario)
            runFrames(scene, [units.player, units.summon], TICK_MS)
            scenario.end(ending)
            expect(armed.timerCallback).not.toHaveBeenCalled()

            for (const unit of [units.player, units.summon]) {
                expect(unit.statusEffects.size).toBe(0)
                expect(unit.conditions.size).toBe(0)
                expect(unit.lifeListeners).toBe(0)
            }
            expect(scene.snapshot()).toEqual(baseline)
            expect(EventBus.listenerCount("gamestate")).toBe(gameStateListeners)
        }
    })
})

/** Mirrors Phaser's UpdateList shutdown: groups destroy their members and drop their `children` list. */
function destroyGroupLikePhaser(group: FakeGroup) {
    group.clear(true, true)
    ;(group as unknown as { children?: unknown }).children = undefined
}

describe("Scene restart", () => {
    it("ends the round's timers and statuses after Phaser already destroyed the groups", () => {
        const scenario = createScenario()
        const armed = armBattle(scenario)
        const { scene, units, game } = scenario
        Object.assign(game, { dragFromBoard: new Map(), battleTimerHud: { update: () => undefined, destroy: vi.fn() } })

        // Same order as a real restart: the UpdateList listens to SHUTDOWN since boot, before `create`
        // registers the scene's own cleanup.
        scene.events.once("shutdown", () => {
            for (const team of [game.playerTeam, game.enemyTeam] as unknown as FakeGroup[]) {
                destroyGroupLikePhaser(team.minions!)
                destroyGroupLikePhaser(team)
            }
        })
        scene.events.once("shutdown", () => game.disposeSceneBindings())

        expect(() => scene.events.emit("shutdown")).not.toThrow()
        expect(game.battleTimerHud.destroy).toHaveBeenCalledTimes(1)

        for (const unit of [units.player, units.enemy, units.summon]) {
            expect(unit.statusEffects.size).toBe(0)
            expect(unit.conditions.size).toBe(0)
        }
        for (const fx of armed.fxs) expect(fx.cleanup).toHaveBeenCalledTimes(1)

        scene.frame(EFFECT_MS)
        expect(armed.timerCallback).not.toHaveBeenCalled()
    })
})

describe("Creature between battles", () => {
    function idleCreature() {
        return { scene: { state: "idle" }, active: true, health: 10, maxHealth: 10, shield: 0 }
    }

    it("ignores damage, healing and shields from leftover callbacks", () => {
        const creature = idleCreature()
        const combat = new CreatureCombat(creature as never)

        expect(combat.takeDamage(5, creature as never, "normal")).toBe(0)
        combat.heal(5)
        combat.gainShield(5)

        expect(creature.health).toBe(10)
        expect(creature.shield).toBe(0)
    })
})
