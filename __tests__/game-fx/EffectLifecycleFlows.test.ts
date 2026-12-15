import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { TweenPauseCompensator } from "../../src/game/systems/TweenPauseCompensator"
import { FakeEmitter, FakeGroup, FakeScene } from "../support/fakePhaser"

const freezes = vi.hoisted(() => [] as { target: unknown; duration: number }[])

vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
vi.mock("../../src/game/objects/StatusEffect/Freeze", () => ({
    Freeze: class {
        constructor(
            readonly target: unknown,
            readonly user: unknown,
            readonly duration: number
        ) {}
        start() {
            freezes.push({ target: this.target, duration: this.duration })
        }
    },
}))
// Floor generation is outside this flow; the next floor is built empty so the round resolution runs for real.
vi.mock("../../src/game/tools/Encounter", () => ({ generateEncounter: () => ({ monsters: [], isBoss: false }) }))

// The creature, item and monster registries import each other; load them in an order that resolves the cycles.
const { Banguela } = await import("../../src/game/creature/classes/Banguela")
await import("../../src/game/systems/Items/ItemRegistry")
await import("../../src/game/creature/monsters/MonsterRegistry")
const { EventBus } = await import("../../src/game/tools/EventBus")
const { Blizzard, BLIZZARD_DOT_TICK_RATE_MS } = await import("../../src/game/fx/Blizzard")
const { Game } = await import("../../src/game/scenes/Game")
const { Dot } = await import("../../src/game/objects/StatusEffect/Dot")
const { Monster } = await import("../../src/game/creature/monsters/Monster")
const { BattleTimer, defaultBattleTimerOptions } = await import("../../src/game/systems/BattleTimer")

const FRAME_MS = 16
const OVERTIME = defaultBattleTimerOptions.overtimeSpeedMultiplier
const SPEEDS = [
    ["normal speed", 1],
    ["overtime", OVERTIME],
] as const

class FakeUnit extends FakeEmitter {
    active = true
    statusEffects = new Set<{ update(delta: number): void; getRemainingRawDamage?: () => number }>()
    damageTaken: { value: number; type: string; source?: string }[] = []
    constructor(
        readonly scene: FakeScene,
        public x = 0,
        public y = 0
    ) {
        super()
    }
    takeDamage(value: number, _from: unknown, type: string, _crit: boolean, _emit: boolean, source?: string) {
        this.damageTaken.push({ value, type, source })
    }
    get totalDamage() {
        return this.damageTaken.reduce((sum, hit) => sum + hit.value, 0)
    }
}

function createTeam() {
    const team = new FakeGroup()
    team.minions = new FakeGroup()
    return team
}

/**
 * Mirrors CreatureGroup.preUpdate -> Creature.selfUpdate: status effects advance with the combat
 * (simulated) delta of the frame, the same clock the storm reads.
 */
function frame(scene: FakeScene, units: FakeUnit[], rawDelta = FRAME_MS) {
    scene.frame(rawDelta)
    const combatDelta = scene.combatClock.frameDeltaMs
    for (const unit of units) {
        for (const effect of [...unit.statusEffects]) effect.update(combatDelta)
    }
}

/** Runs whole frames until at least `combatMs` of combat time has passed. */
function runFor(scene: FakeScene, units: FakeUnit[], combatMs: number) {
    const start = scene.combatClock.nowMs
    while (scene.combatClock.nowMs - start < combatMs) frame(scene, units)
}

/**
 * Values the scenario hands to the Blizzard constructor (test fixtures, not game balance). The duration is derived
 * from the storm's tick interval, with a margin for the simulation step, so the damage always spans several ticks.
 */
const BLIZZARD_CONFIG = {
    tickDamage: 10,
    scale: 1,
    damageDuration: BLIZZARD_DOT_TICK_RATE_MS * 2 + FRAME_MS * 4,
    freezeDuration: 300,
}

function createBlizzardScenario(speed: number, prepare?: (scene: FakeScene) => void) {
    const scene = new FakeScene()
    scene.setGameSpeed(speed)
    prepare?.(scene)
    const enemies = createTeam()
    const target = Object.assign(new FakeUnit(scene), { team: enemies })
    const summon = new FakeUnit(scene)
    enemies.add(target)
    enemies.minions!.add(summon)

    const caster = Object.assign(new FakeUnit(scene), {
        abilityName: "Blizzard",
        stopChanneling: vi.fn(),
        calculateDamage: (value: number) => ({ value, crit: false }),
    })

    const baseline = scene.snapshot()
    const gameStateListeners = EventBus.listenerCount("gamestate")
    const { tickDamage, scale, damageDuration, freezeDuration } = BLIZZARD_CONFIG
    const blizzard = new Blizzard(caster as never, target as never, tickDamage, scale, damageDuration, freezeDuration)

    return { scene, enemies, target, summon, caster, blizzard, baseline, gameStateListeners, damageDuration }
}

/**
 * A real Game scene instance (prototype and round-resolution methods untouched) wired to the fake scene systems.
 * Only collaborators outside the round flow are doubles: the teams' rewards and persistence.
 */
function createGame(scene: FakeScene, enemies: FakeGroup, outcome: "victory" | "defeat") {
    const game = Object.create(Game.prototype) as InstanceType<typeof Game>
    const enemyTeam = Object.assign(enemies, {
        augments: new Map(),
        isWiped: () => outcome === "victory",
        reset: vi.fn(),
    })
    const playerTeam = {
        augments: new Map(),
        isWiped: () => outcome === "defeat",
        reset: vi.fn(),
        grantFloorReward: vi.fn(),
        grantDefeatConsolation: vi.fn(),
    }

    Object.assign(game, {
        state: "fighting",
        floor: 2,
        playerLives: 3,
        endingRound: false,
        fastVictory: false,
        manualGameSpeed: 1,
        combatClock: scene.combatClock,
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
        projectiles: scene.projectiles,
        enemyTeam,
        playerTeam,
        saveProgress: vi.fn(),
    })

    return game as InstanceType<typeof Game> & { playerTeam: typeof playerTeam }
}

beforeEach(() => {
    freezes.length = 0
    // Each scenario owns its own scene; drop round listeners left by effects from previous scenarios.
    EventBus.removeAllListeners("gamestate")
})

/**
 * Damage a cold Dot built from the scenario configuration deals over its full course: the tick damage and
 * duration handed to the Blizzard and the storm's tick interval. Nothing is copied from the Dot the storm produced,
 * so any change to the damage the storm passes on shows up as a mismatch.
 */
function expectedStormDamage(scene: FakeScene) {
    const unit = new FakeUnit(scene)
    const reference = new Dot({
        abilityName: "reference",
        damageType: "cold",
        duration: BLIZZARD_CONFIG.damageDuration,
        target: unit as never,
        tickDamage: BLIZZARD_CONFIG.tickDamage,
        tickRate: BLIZZARD_DOT_TICK_RATE_MS,
        user: { calculateDamage: (value: number) => ({ value, crit: false }) } as never,
    })
    reference.start()
    for (let guard = 0; unit.statusEffects.size > 0 && guard < 10_000; guard++) reference.update(FRAME_MS)
    return unit.totalDamage
}

describe("Blizzard lifecycle", () => {
    describe.each(SPEEDS)("at %s", (_label, speed) => {
        it("expires after its damage duration of raw combat time even when it hits nobody", () => {
            const { scene, blizzard, caster, baseline, gameStateListeners, damageDuration } = createBlizzardScenario(speed)
            expect(scene.snapshot().colliders).toBe(baseline.colliders + 2)

            const step = FRAME_MS * speed
            runFor(scene, [], damageDuration - step * 2)
            expect(blizzard.active).toBe(true)
            expect(caster.stopChanneling).not.toHaveBeenCalled()

            runFor(scene, [], step * 3)
            expect(blizzard.active).toBe(false)
            expect(caster.stopChanneling).toHaveBeenCalledTimes(1)
            expect(scene.snapshot()).toEqual(baseline)
            expect(EventBus.listenerCount("gamestate")).toBe(gameStateListeners)

            runFor(scene, [], damageDuration)
            expect(caster.stopChanneling).toHaveBeenCalledTimes(1)
        })

        it("damages and freezes units and summons once each, ending together with the damage of an immediate hit", () => {
            const { scene, enemies, target, summon, caster, blizzard, baseline, damageDuration } = createBlizzardScenario(speed)

            scene.world.overlap(enemies, target)
            scene.world.overlap(enemies.minions, summon)
            scene.world.overlap(enemies, target)
            scene.world.overlap(enemies.minions, summon)

            expect(freezes).toEqual([
                { target, duration: BLIZZARD_CONFIG.freezeDuration },
                { target: summon, duration: BLIZZARD_CONFIG.freezeDuration },
            ])
            expect(target.statusEffects.size).toBe(1)
            expect(summon.statusEffects.size).toBe(1)
            const expectedDamage = expectedStormDamage(scene)
            expect(expectedDamage).toBeGreaterThan(BLIZZARD_CONFIG.tickDamage)

            const step = FRAME_MS * speed
            let elapsed = 0
            while (blizzard.active && elapsed < damageDuration * 4) {
                frame(scene, [target, summon])
                elapsed += scene.combatClock.frameDeltaMs
            }

            // The storm and the damage share one clock: both end within the same frame window of combat time.
            expect(elapsed).toBeGreaterThanOrEqual(damageDuration)
            expect(elapsed).toBeLessThan(damageDuration + step * 2)
            runFor(scene, [target, summon], step * 2)

            expect(target.statusEffects.size).toBe(0)
            expect(summon.statusEffects.size).toBe(0)
            expect(target.totalDamage).toBeCloseTo(expectedDamage)
            expect(summon.totalDamage).toBeCloseTo(expectedDamage)
            expect(target.damageTaken.every((hit) => hit.type === "cold" && hit.source === caster.abilityName)).toBe(true)
            expect(caster.stopChanneling).toHaveBeenCalledTimes(1)
            expect(scene.snapshot()).toEqual(baseline)
        })

        it("still hits a unit that enters late in the window", () => {
            const { scene, enemies, blizzard, damageDuration } = createBlizzardScenario(speed)
            const lateUnit = new FakeUnit(scene)

            runFor(scene, [], damageDuration - FRAME_MS * speed * 3)
            expect(blizzard.active).toBe(true)

            scene.world.overlap(enemies, lateUnit)

            expect(lateUnit.statusEffects.size).toBe(1)
            expect(freezes.map((freeze) => freeze.target)).toContain(lateUnit)
        })
    })

    it.each(["victory", "defeat"] as const)("returns the colliders to the previous count when Game resolves a %s", (outcome) => {
        let preexisting: unknown
        const scenario = createBlizzardScenario(1, (scene) => {
            // A collider owned by something else must survive the round resolution.
            preexisting = scene.physics.add.overlap(new FakeGroup(), new FakeGroup())
        })
        const { scene, enemies, blizzard, caster, baseline, gameStateListeners, damageDuration } = scenario
        expect(baseline.colliders).toBe(1)
        expect(scene.snapshot().colliders).toBe(baseline.colliders + 2)

        const game = createGame(scene, enemies, outcome)
        const { floor, playerLives } = game

        // Real path used by Creature.wipeCheck: finishRound -> endRoundSoon -> finishRoundNow -> onFloorDefeated/onPlayerDefeated.
        game.finishRound()
        scene.frame(FRAME_MS)

        if (outcome === "victory") {
            expect(game.floor).toBe(floor + 1)
            expect(game.playerTeam.grantFloorReward).toHaveBeenCalledTimes(1)
        } else {
            expect(game.playerLives).toBe(playerLives - 1)
            expect(game.playerTeam.grantDefeatConsolation).toHaveBeenCalledTimes(1)
        }
        expect(game.state).toBe("idle")

        expect(blizzard.active).toBe(false)
        expect(caster.stopChanneling).toHaveBeenCalledTimes(1)
        expect(scene.snapshot()).toEqual(baseline)
        expect(scene.world.colliders).toEqual([preexisting])
        expect(EventBus.listenerCount("gamestate")).toBe(gameStateListeners)

        runFor(scene, [], damageDuration * 2)
        expect(caster.stopChanneling).toHaveBeenCalledTimes(1)
        expect(scene.world.colliders).toEqual([preexisting])
    })

    it("resolves the round exactly once when the speed changes while it is ending", () => {
        const { scene, enemies } = createBlizzardScenario(1)
        const game = createGame(scene, enemies, "victory")
        const { floor } = game

        game.finishRound()
        game.setManualGameSpeed(OVERTIME)
        game.finishRound()
        game.endRoundSoon()
        runFor(scene, [], FRAME_MS * 60)

        expect(game.floor).toBe(floor + 1)
        expect(game.playerTeam.grantFloorReward).toHaveBeenCalledTimes(1)
        expect(game.state).toBe("idle")
        // The combat clock follows the effective speed Phaser's systems were given.
        expect(scene.combatClock.speed).toBe(OVERTIME)
        expect(scene.time.timeScale).toBe(OVERTIME)
    })

    it("keeps the storm alive after the caster dies until its own expiry", () => {
        const { scene, blizzard, caster, damageDuration } = createBlizzardScenario(1)

        caster.active = false
        caster.emit("died")
        runFor(scene, [], damageDuration / 2)

        expect(blizzard.active).toBe(true)
        runFor(scene, [], damageDuration)
        expect(blizzard.active).toBe(false)
    })
})

/** Minimal Phaser Game double: pause/resume flip `isPaused` and emit the core events, as Phaser does. */
class FakePhaserGame extends FakeEmitter {
    isPaused = false
    readonly events = new FakeEmitter()
    pause() {
        const wasPaused = this.isPaused
        this.isPaused = true
        if (!wasPaused) this.events.emit("pause")
    }
    resume() {
        const wasPaused = this.isPaused
        this.isPaused = false
        if (wasPaused) this.events.emit("resume", 0)
    }
}

/**
 * The real Game scene wiring of the combat clock: Game.installCombatClock registers on the scene
 * systems and on the Phaser game, and each frame follows Phaser's order: PRE_UPDATE (clock),
 * timers, UPDATE listeners, then Game.update.
 */
function createSceneGame(outcome: "victory" | "defeat" = "victory") {
    const { scene, enemies } = createBlizzardScenario(1)
    const game = createGame(scene, enemies, outcome)
    const sys = { events: new FakeEmitter() }
    const phaserGame = new FakePhaserGame()
    const hud = { update: vi.fn() }
    const tweenClock = Object.assign(scene.tweens, { startTime: Date.now(), prevTime: Date.now() })
    Object.assign(scene.world, { _elapsed: 0 })
    Object.assign(game, {
        sys,
        game: phaserGame,
        battleTimerHud: hud,
        tweenPauseCompensator: new TweenPauseCompensator(),
    })
    ;(game as unknown as { installCombatClock(): void }).installCombatClock()

    const frame = (raw: number) => {
        sys.events.emit("preupdate", 0, raw)
        scene.time.advance(raw * scene.time.timeScale)
        scene.events.emit("update", scene.time.now, raw)
        game.update(0, raw)
    }

    return { scene, game, sys, phaserGame, hud, tweenClock, frame }
}

describe("Game combat clock through the real scene flow", () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ["Date"] })
        vi.setSystemTime(1_000_000)
    })
    afterEach(() => {
        vi.useRealTimers()
        EventBus.removeAllListeners("game-speed")
    })

    it.each([60, 144])(
        "keeps the timer on real time, applies overtime once, updates the HUD and resolves once (%s Hz, manual speed)",
        (hz) => {
            const { scene, game, hud, frame } = createSceneGame()
            const raw = 1000 / hz
            const manual = 2
            const speeds: number[] = []
            EventBus.on("game-speed", (speed: number) => speeds.push(speed))
            game.setManualGameSpeed(manual)
            ;(game as unknown as { startBattleTimer(): void }).startBattleTimer()
            const startedAt = scene.combatClock.nowMs

            let frames = 0
            while (!game.battleTimer.isExpired) {
                frame(raw)
                frames++
            }
            const expiredAtCombat = scene.combatClock.nowMs
            for (let i = 0; i < hz; i++) frame(raw)

            // Battle timer contract: real combat time, unaffected by the manual speed.
            expect(frames * raw).toBeGreaterThanOrEqual(game.battleTimer.durationMs - 1e-6)
            expect(frames * raw).toBeLessThan(game.battleTimer.durationMs + raw)
            // The rules ran at the manual speed until overtime, then at manual x overtime.
            expect(expiredAtCombat - startedAt).toBeCloseTo(frames * raw * manual, 6)
            expect(scene.combatClock.speed).toBe(manual * OVERTIME)
            expect(speeds.filter((speed) => speed === manual * OVERTIME)).toHaveLength(1)
            expect(scene.time.timeScale).toBe(manual * OVERTIME)
            expect(hud.update.mock.calls.length).toBeGreaterThanOrEqual(frames + hz)

            const { floor } = game
            game.finishRound()
            game.finishRound()
            for (let i = 0; i < hz; i++) frame(raw)
            game.endRoundSoon()

            expect(game.floor).toBe(floor + 1)
            expect(game.playerTeam.grantFloorReward).toHaveBeenCalledTimes(1)
            expect(game.state).toBe("idle")
            // Leaving combat returns to the manual speed for every timing system.
            expect(scene.combatClock.speed).toBe(manual)
            expect(scene.time.timeScale).toBe(manual)
        }
    )

    it("does not spend combat time, battle time or tween time while the menu pauses the game", () => {
        const { scene, game, phaserGame, tweenClock, frame } = createSceneGame()
        ;(game as unknown as { startBattleTimer(): void }).startBattleTimer()
        for (let i = 0; i < 30; i++) frame(1000 / 144)
        const before = { combat: scene.combatClock.nowMs, battle: game.battleTimer.elapsedMs, tween: tweenClock.prevTime - tweenClock.startTime }

        phaserGame.pause()
        // Paused: Phaser delivers no frames while the wall clock keeps going.
        vi.setSystemTime(Date.now() + 300)
        phaserGame.resume()

        expect(scene.combatClock.nowMs).toBe(before.combat)
        expect(game.battleTimer.elapsedMs).toBe(before.battle)
        // The tween manager's reference times moved with the pause: its own time did not advance.
        expect(tweenClock.prevTime - tweenClock.startTime).toBe(before.tween)
        expect(Date.now() - tweenClock.prevTime).toBe(0)
    })

    it("keeps the pending physics step in simulated time when overtime changes the speed", () => {
        const { scene, game } = createSceneGame()
        const world = scene.world as unknown as { timeScale: number; _elapsed: number }
        world._elapsed = 14

        game.setManualGameSpeed(4)

        expect(world.timeScale).toBeCloseTo(1 / 4)
        expect(world._elapsed).toBeCloseTo(14 / 4)
        expect(scene.combatClock.speed).toBe(4)
    })

    it("removes the clock and pause listeners when the scene shuts down", () => {
        const { sys, phaserGame } = createSceneGame()
        expect(sys.events.listenerCount("preupdate")).toBe(1)
        expect(phaserGame.events.listenerCount("pause")).toBe(1)

        sys.events.emit("shutdown")

        expect(sys.events.listenerCount("preupdate")).toBe(0)
        expect(sys.events.listenerCount("destroy")).toBe(0)
        expect(phaserGame.events.listenerCount("pause")).toBe(0)
        expect(phaserGame.events.listenerCount("resume")).toBe(0)
    })
})

function createBanguelaScenario(options: { abilityPower?: number } = {}) {
    const scene = new FakeScene()
    const enemies = createTeam()
    const target = new FakeUnit(scene, 300, 0)
    enemies.add(target)

    const banguela = Object.create(Banguela.prototype) as InstanceType<typeof Banguela> & FakeEmitter
    Object.assign(banguela, {
        scene,
        x: 0,
        y: 0,
        active: true,
        facing: "right",
        abilityPower: options.abilityPower ?? 100,
        attackDamage: 50,
        abilityName: "Flaming Orbs",
        casting: false,
        target,
        calculateDamage: (value: number) => ({ value, crit: false }),
        getEnemyTeam: () => enemies,
    })

    const baseline = scene.snapshot()
    const gameStateListeners = EventBus.listenerCount("gamestate")
    banguela.castAbility()

    return { scene, enemies, target, banguela, baseline, gameStateListeners }
}

function preparedResources(scene: FakeScene) {
    const orbs = [...scene.perRoundFx.children]
    const fireballs = [...scene.projectiles.children] as { active: boolean; visible: boolean; destroyed: boolean; body: { velocity: { x: number } } }[]
    return { orbs, fireballs }
}

/** Advances the scene until every prepared orb has reached its launch moment (fired or released). */
function runTimers(scene: FakeScene, orbs: unknown[]) {
    for (let guard = 0; guard < 500 && orbs.some((orb) => !(orb as { destroyed: boolean }).destroyed); guard++) {
        scene.frame(FRAME_MS)
    }
}

function expectFullyReleased(scenario: ReturnType<typeof createBanguelaScenario>) {
    const { scene, banguela, baseline, gameStateListeners } = scenario
    expect(scene.snapshot()).toEqual(baseline)
    expect(EventBus.listenerCount("gamestate")).toBe(gameStateListeners)
    expect(banguela.listenerCount("died")).toBe(0)
    expect(banguela.listenerCount("destroy")).toBe(0)
}

describe("Banguela flaming orbs lifecycle", () => {
    it("prepares orbs with light, rotation and a hidden fireball each", () => {
        const { scene, baseline } = createBanguelaScenario()
        const { orbs, fireballs } = preparedResources(scene)

        expect(orbs.length).toBeGreaterThan(0)
        expect(fireballs).toHaveLength(orbs.length)
        expect(fireballs.every((fireball) => !fireball.active && !fireball.visible)).toBe(true)
        expect(scene.snapshot().lights).toBeGreaterThan(baseline.lights)
        expect(scene.snapshot().tweens).toBeGreaterThan(baseline.tweens)
    })

    it.each([
        ["the target is removed", (s: ReturnType<typeof createBanguelaScenario>) => (s.banguela.target = undefined)],
        ["the target becomes inactive", (s: ReturnType<typeof createBanguelaScenario>) => (s.target.active = false)],
    ])("releases orb, light, rotation and hidden fireball without firing when %s", (_label, loseTarget) => {
        const scenario = createBanguelaScenario()
        const { orbs, fireballs } = preparedResources(scenario.scene)

        loseTarget(scenario)
        runTimers(scenario.scene, orbs)

        expect(orbs.every((orb) => (orb as { destroyed: boolean }).destroyed)).toBe(true)
        expect(fireballs.every((fireball) => fireball.destroyed && !fireball.visible)).toBe(true)
        expect(scenario.target.damageTaken).toHaveLength(0)
        expectFullyReleased(scenario)
    })

    it.each([
        ["Banguela dies", (s: ReturnType<typeof createBanguelaScenario>) => {
            s.banguela.active = false
            s.banguela.emit("died")
        }],
        ["the round returns to idle", () => EventBus.emit("gamestate", "idle")],
    ])("releases every prepared orb immediately when %s", (_label, interrupt) => {
        const scenario = createBanguelaScenario()

        const { orbs } = preparedResources(scenario.scene)
        interrupt(scenario)

        expectFullyReleased(scenario)
        runTimers(scenario.scene, orbs)
        expect(scenario.target.damageTaken).toHaveLength(0)
    })

    it("fires every orb at a valid target and hands each fireball to its own lifecycle", () => {
        const scenario = createBanguelaScenario()
        const { scene, enemies, target, baseline } = scenario
        const { orbs, fireballs } = preparedResources(scene)

        runTimers(scene, orbs)

        expect(orbs.every((orb) => (orb as { destroyed: boolean }).destroyed)).toBe(true)
        expect(fireballs.every((fireball) => fireball.active && fireball.visible && fireball.body.velocity.x > 0)).toBe(true)
        expect(scene.perRoundFx.children.size).toBe(baseline.perRoundFx)
        expect(scenario.banguela.listenerCount("died")).toBe(0)

        scene.world.overlap(enemies, target)

        expect(target.damageTaken).toHaveLength(fireballs.length)
        expect(target.damageTaken.every((hit) => hit.type === "fire" && hit.source === "Flaming Orbs" && hit.value > 0)).toBe(true)
        expectFullyReleased(scenario)
    })
})

describe("Boss aura glow lifecycle", () => {
    function createBoss(scene: FakeScene) {
        const boss = Object.create(Monster.prototype) as InstanceType<typeof Monster> & FakeEmitter
        const glows: { destroyed: boolean }[] = []
        Object.assign(boss, {
            scene,
            challengeRating: 10,
            postFX: {
                addGlow: () => {
                    const glow = { outerStrength: 0, innerStrength: 0, destroyed: false, destroy: () => (glow.destroyed = true) }
                    glows.push(glow)
                    return glow
                },
                remove: () => undefined,
            },
        })
        ;(boss as unknown as { addDarkAura(): void }).addDarkAura()
        return { boss, glows }
    }

    it("does not accumulate glow tweens when bosses are created and destroyed repeatedly", () => {
        const scene = new FakeScene()
        const baseline = scene.tweens.active.size

        for (let cycle = 0; cycle < 10; cycle++) {
            const { boss, glows } = createBoss(scene)
            expect(scene.tweens.active.size).toBe(baseline + 1)

            boss.destroy()

            expect(scene.tweens.active.size).toBe(baseline)
            expect(glows.every((glow) => glow.destroyed)).toBe(true)
        }
    })

    it("replaces the previous glow instead of stacking tweens and removes it on demand", () => {
        const scene = new FakeScene()
        const { boss, glows } = createBoss(scene)

        boss.addGlow(0xffffff, 2)
        expect(scene.tweens.active.size).toBe(1)
        expect(glows[0].destroyed).toBe(true)

        boss.removeAuraGlow()
        expect(scene.tweens.active.size).toBe(0)
        expect(boss.auraGlow).toBeUndefined()
        expect(boss.listenerCount("destroy")).toBe(0)
    })
})
