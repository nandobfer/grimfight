import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ArcadeWorldMirror, TweenManagerMirror } from "../support/phaserTimingMirrors"
import { FakeEmitter, FakeGroup, FakeScene, type FakeSprite } from "../support/fakePhaser"
import { FakeAnimationManager } from "../support/fakeAnimationManager"
import { installAnimationClock } from "../support/phaserAnimationClock"
import { fxTextures } from "../support/fxTextures"
import { GraphicsQualityController } from "../../src/game/systems/Graphics/GraphicsQualityController"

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
    /** Mirrors Creature.expireStatusEffects, called by every battle ending. */
    expireStatusEffects() {
        for (const effect of [...this.statusEffects]) (effect as { expire?: () => void }).expire?.()
        this.statusEffects.clear()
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
        getEnemyTeam: () => enemies,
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
        getChildren: () => [],
        grantFloorReward: vi.fn(),
        grantDefeatConsolation: vi.fn(),
        damageChart: { flush: vi.fn(), reset: vi.fn() },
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
 * systems and on the Phaser game. Physics and tweens are line-for-line mirrors of Phaser's Arcade
 * World and TweenManager (support/phaserTimingMirrors). Each frame follows Phaser's order:
 * PRE_UPDATE (clock + pending physics scale), then UPDATE in registration order (timers, tweens,
 * Arcade World, game listeners), then Game.update. A paused game delivers no frame (Phaser's
 * Game.step returns early) while the wall clock keeps running.
 */
function createSceneGame() {
    const { scene, enemies } = createBlizzardScenario(1)
    const game = createGame(scene, enemies, "victory")
    const sys = { events: new FakeEmitter() }
    const phaserGame = new FakePhaserGame()
    const hud = { update: vi.fn() }
    // Wall clock (Date.now, faked by the suite) shared by the tween manager and TweenClockResync.
    const advanceWall = (ms: number) => vi.setSystemTime(Date.now() + ms)
    const world = new ArcadeWorldMirror()
    const tweens = new TweenManagerMirror()
    Object.assign(game, {
        sys,
        game: phaserGame,
        battleTimerHud: hud,
        physics: { ...scene.physics, world },
        tweens,
    })
    const wiring = game as unknown as { installCombatClock(): void; installTweenClockResync(): void }
    wiring.installCombatClock()
    wiring.installTweenClockResync()

    const frame = (raw: number) => {
        advanceWall(raw)
        if (phaserGame.isPaused) return
        sys.events.emit("preupdate", 0, raw)
        scene.time.advance(raw * scene.time.timeScale)
        tweens.update()
        world.update(0, raw)
        scene.events.emit("update", scene.time.now, raw)
        game.update(0, raw)
    }
    const wait = (wallMs: number) => advanceWall(wallMs)

    return { scene, game, enemies, sys, phaserGame, hud, world, tweens, frame, wait }
}

// The full sequence through real creatures, CreatureGroup.preUpdate, a real dash and the real death
// path lives in __tests__/game-scene/CombatSpeedSceneFlow.test.ts.
describe("Game combat clock wiring", () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ["Date"] })
        vi.setSystemTime(1_000_000)
    })
    afterEach(() => {
        vi.useRealTimers()
        EventBus.removeAllListeners("game-speed")
    })
    it("applies a new physics scale only at the next frame boundary, keeping the pending step in simulated time", () => {
        const { scene, game, world, sys } = createSceneGame()
        world._elapsed = 14

        game.setManualGameSpeed(4)
        // Still inside the current frame (possibly inside World.update): Arcade is untouched.
        expect(world.timeScale).toBe(1)
        expect(world._elapsed).toBe(14)
        expect(scene.combatClock.speed).toBe(4)

        sys.events.emit("preupdate", 0, 0)
        expect(world.timeScale).toBeCloseTo(1 / 4)
        expect(world._elapsed).toBeCloseTo(14 / 4)
    })

    it("does not spend combat time, battle time or tween time while the menu pauses the game", () => {
        const { scene, game, phaserGame, tweens, frame, wait } = createSceneGame()
        // the battle timer starts the way RoundFlow.start starts it (teams stay as built)
        game.battleTimer.start()
        ;(game as unknown as { applyGameSpeed(): void }).applyGameSpeed()
        for (let i = 0; i < 30; i++) frame(1000 / 144)
        const before = { combat: scene.combatClock.nowMs, battle: game.battleTimer.elapsedMs, tween: tweens.progressMs }

        phaserGame.pause()
        wait(300)
        phaserGame.resume()
        frame(1000 / 144)

        expect(scene.combatClock.nowMs - before.combat).toBeCloseTo(1000 / 144, 6)
        expect(game.battleTimer.elapsedMs - before.battle).toBeCloseTo(1000 / 144, 6)
        expect(tweens.progressMs - before.tween).toBeLessThanOrEqual((1000 / 144) * 2)
    })

    it("removes the clock and pause listeners when the scene shuts down", () => {
        const { sys, phaserGame } = createSceneGame()
        expect(sys.events.listenerCount("preupdate")).toBe(1)
        expect(phaserGame.events.listenerCount("resume")).toBe(1)

        sys.events.emit("shutdown")

        expect(sys.events.listenerCount("preupdate")).toBe(0)
        expect(sys.events.listenerCount("destroy")).toBe(0)
        expect(phaserGame.events.listenerCount("resume")).toBe(0)
        expect(phaserGame.events.listenerCount("visible")).toBe(0)
    })
})

function createBanguelaScenario(options: { abilityPower?: number; scene?: FakeScene } = {}) {
    const scene = options.scene ?? new FakeScene()
    const enemies = createTeam()
    const game = createGame(scene, enemies, "victory")
    Object.assign(scene, { onRoundDispose: game.onRoundDispose.bind(game) })
    const target = new FakeUnit(scene, 300, 0)
    Object.assign(scene, { anims: new FakeAnimationManager(), textures: fxTextures })
    enemies.add(target)

    const banguela = Object.create(Banguela.prototype) as InstanceType<typeof Banguela> & FakeEmitter
    Object.assign(banguela, {
        scene,
        x: 0,
        y: 0,
        active: true,
        facing: "right",
        unamplifiedAttackDamage: 50,
        abilityName: "Flaming Orbs",
        casting: false,
        target,
        calculateDamage: (value: number) => ({ value, crit: false }),
        getEnemyTeam: () => enemies,
    })

    banguela.attributes.power.reset(options.abilityPower ?? 100)
    const baseline = scene.snapshot()
    const gameStateListeners = EventBus.listenerCount("gamestate")
    banguela.castAbility()

    return { scene, game, enemies, target, banguela, baseline, gameStateListeners }
}

function preparedResources(scene: FakeScene) {
    const orbs = [...scene.perRoundFx.children] as (FakeSprite & { alpha: number })[]
    const fireballs = [...scene.projectiles.children] as (FakeSprite & { alpha: number; light?: { x: number; y: number }; startX: number; startY: number })[]
    return { orbs, fireballs }
}

/** Advances the scene until every prepared orb has reached its launch moment (fired or released). */
function runTimers(scene: FakeScene, orbs: FakeSprite[]) {
    const { fireballs } = preparedResources(scene)
    for (let guard = 0; guard < 500 && orbs.some((orb) => !orb.destroyed); guard++) {
        scene.frame(FRAME_MS)
        for (const p of fireballs) {
            if (p.active) p.setPosition(p.x + p.body.velocity.x * FRAME_MS / 1000, p.y + p.body.velocity.y * FRAME_MS / 1000)
        }
        scene.events.emit("postupdate")
        scene.events.emit("render")
    }
}

function expectFullyReleased(scenario: ReturnType<typeof createBanguelaScenario>) {
    const { scene, banguela, baseline, gameStateListeners } = scenario
    expect(scene.snapshot()).toEqual(baseline)
    expect(scene.events.listenerCount("postupdate")).toBe(0)
    expect(scene.events.listenerCount("render")).toBe(0)
    expect(EventBus.listenerCount("gamestate")).toBe(gameStateListeners)
    expect(banguela.listenerCount("died")).toBe(0)
    expect(banguela.listenerCount("destroy")).toBe(0)
    expect(Reflect.get(scenario.game, "roundLifetime")?.size ?? 0).toBe(0)
}

describe("Banguela flaming orbs lifecycle", () => {
    it("allocates nothing for an empty volley", () => {
        expectFullyReleased(createBanguelaScenario({ abilityPower: 0 }))
    })

    it("plays the looping preparation on every orb and advances frames before launch", () => {
        const scenario = createBanguelaScenario()
        const { scene } = scenario
        const { orbs, fireballs } = preparedResources(scene)
        expect(orbs.length).toBeGreaterThan(0)
        const clip = fxTextures.get("fx-flaming-orb")!.customData.clips.play
        const clocks = orbs.map(orb => {
            expect(orb.playing).toBe("rig:fx-flaming-orb:preparation")
            const anim = scene.anims.get(orb.playing!)
            expect(anim.repeat).toBe(-1)
            const clock = installAnimationClock(orb, [{ key: anim.key, frames: anim.frames.length, frameRate: anim.frameRate, repeat: anim.repeat }])
            clock.state.play(anim.key)
            expect(clock.state.currentFrame.index).toBe(1)
            return clock
        })
        const elapsed = 1.5 * 1000 / clip.fps
        scene.frame(elapsed)
        for (const clock of clocks) {
            clock.step(elapsed)
            expect(clock.state.isPlaying).toBe(true)
            expect(clock.state.currentFrame.index).toBe(2)
        }
        expect(orbs.every(orb => orb.active && orb.visible)).toBe(true)
        expect(fireballs.every(p => !p.active)).toBe(true)
        scenario.game.disposeRoundResources()
        expectFullyReleased(scenario)
    })

    it("forms each stationary sprite with only its hidden projectile's light", () => {
        const scenario = createBanguelaScenario()
        const { scene, baseline } = scenario
        const { orbs, fireballs } = preparedResources(scene)

        expect(orbs.length).toBeGreaterThan(0)
        expect(fireballs).toHaveLength(orbs.length)
        expect(fireballs.every((fireball) => !fireball.active && !fireball.visible)).toBe(true)
        expect(scene.snapshot().lights - baseline.lights).toBe(orbs.length)
        for (const [i, orb] of orbs.entries()) {
            expect(orb.texture).toBe("fx-flaming-orb")
            expect(orb.body).toBeUndefined()
            expect(fireballs[i].light).toMatchObject({ x: orb.x, y: orb.y })
            const growth = scene.tweens.getTweens().filter(t => t.config.targets === orb)
            expect(growth).toHaveLength(1)
            expect(growth[0].config.scaleX).toBeGreaterThan(orb.scaleX)
            expect(growth[0].config.scaleX).toBe(1 / fxTextures.get("fx-flaming-orb")!.customData.meta.resolution)
            expect(growth[0].config.repeat).not.toBe(-1)
        }
        scenario.game.disposeRoundResources()
        scenario.game.disposeRoundResources()
        scene.frame(10000)
        expectFullyReleased(scenario)
    })

    it("keeps all charges and launches when the budget runs out and remaining lights are revoked", () => {
        const scene = new FakeScene()
        const quality = new GraphicsQualityController({
            capabilities: { webgl: true }, bus: new FakeEmitter(),
            storage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
            lights: { add: () => scene.lights.addLight(), remove: light => scene.lights.removeLight(light as never) },
        })
        Object.assign(scene, { graphicsQuality: quality })
        const scenario = createBanguelaScenario({ scene, abilityPower: 400 })
        const { orbs, fireballs } = preparedResources(scene)
        expect(orbs.length).toBeGreaterThan(quality.profile.lights.maxDynamicLights)
        expect(scene.lights.active.size).toBe(quality.profile.lights.maxDynamicLights)
        quality.setPreset("low")
        expect(scene.lights.active.size).toBe(0)
        expect(orbs.every(o => o.active && o.visible)).toBe(true)
        expect(fireballs.every(p => !p.light)).toBe(true)
        runTimers(scene, orbs)
        scene.world.overlap(scenario.enemies, scenario.target)
        expect(scenario.target.damageTaken).toHaveLength(orbs.length)
        expectFullyReleased(scenario)
        quality.dispose()
    })

    it.each(["death", "retarget"])("keeps individual origins and deadlines through speed change and %s", (event) => {
        const draws = vi.spyOn(Phaser.Math, "FloatBetween")
        let index = 0
        draws.mockImplementation((min, max) => {
            const draw = index++
            if (draw < 2) return min
            return draw % 2 ? max : (min + max) / 2
        })
        const scenario = createBanguelaScenario()
        draws.mockRestore()
        const { scene, banguela, enemies, target } = scenario
        const { orbs, fireballs } = preparedResources(scene)
        expect(index).toBe(2 * orbs.length)
        const positions = orbs.map(o => [o.x, o.y])
        expect(positions[0]).not.toEqual(positions[1])
        const [first, last] = scene.time.timers.map(t => t.due)
        expect(last).toBeGreaterThan(first)
        expect(scene.tweens.getTweens().find(t => t.config.targets === orbs[0])!.config.duration).toBeLessThan(first)
        banguela.x += 500
        scene.frame(first - 1)
        expect(fireballs.every(p => !p.active)).toBe(true)
        expect(orbs.map(o => [o.x, o.y])).toEqual(positions)
        scene.frame(1)
        expect(fireballs.filter(p => p.active)).toEqual([fireballs[0]])
        expect([fireballs[0].startX, fireballs[0].startY]).toEqual(positions[0])
        const replacement = new FakeUnit(scene, -300, 0)
        enemies.add(replacement)
        if (event === "death") {
            banguela.active = false
            banguela.emit("died")
        } else Object.assign(banguela, { target: replacement })
        scene.setGameSpeed(2)
        scene.frame((last - first - 2) / 2)
        expect(fireballs.filter(p => p.active)).toHaveLength(1)
        scene.frame(1)
        expect(fireballs[0].active).toBe(true)
        for (const [i, p] of fireballs.entries()) {
            if (!i) continue
            if (event === "death") expect(p.destroyed).toBe(true)
            else {
                expect([p.startX, p.startY]).toEqual(positions[i])
                expect(p.body.velocity.x).toBeLessThan(0)
            }
        }
        scene.world.overlap(enemies, event === "death" ? target : replacement)
        expect((event === "death" ? target : replacement).damageTaken).toHaveLength(event === "death" ? 1 : orbs.length)
        expectFullyReleased(scenario)
    })

    it.each([
        ["the target is removed", (s: ReturnType<typeof createBanguelaScenario>) => (s.banguela.target = undefined)],
        ["the target becomes inactive", (s: ReturnType<typeof createBanguelaScenario>) => (s.target.active = false)],
    ])("releases formation and hidden fireball without firing when %s", (_label, loseTarget) => {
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
        ["Banguela is destroyed", (s: ReturnType<typeof createBanguelaScenario>) => s.banguela.emit("destroy")],
        ["the round returns to idle", () => EventBus.emit("gamestate", "idle")],
    ])("releases every prepared orb immediately when %s", (_label, interrupt) => {
        const scenario = createBanguelaScenario()

        const { orbs } = preparedResources(scenario.scene)
        interrupt(scenario)

        expectFullyReleased(scenario)
        runTimers(scenario.scene, orbs)
        expect(scenario.target.damageTaken).toHaveLength(0)
    })

    it.each(["render", "contact", "round"])("keeps a blended frame when the first step exceeds the exit distance until %s", end => {
        const scenario = createBanguelaScenario()
        const { scene, enemies, target, game } = scenario
        const { orbs, fireballs } = preparedResources(scene)
        scene.frame(Math.max(...scene.time.timers.map(t => t.due)))
        const [shot] = fireballs
        const [orb] = orbs
        const velocity = { x: shot.body.velocity.x, y: shot.body.velocity.y }
        const advance = (frames: number) => {
            const seconds = frames * 10 / 60
            shot.setPosition(shot.startX + velocity.x * seconds, shot.startY + velocity.y * seconds)
            scene.events.emit("postupdate")
            expect(shot.body.velocity).toMatchObject(velocity)
        }
        for (const frames of [1, 2]) {
            advance(frames)
            expect(orb).toMatchObject({ active: true, visible: true, x: shot.x, y: shot.y })
            for (const alpha of [orb.alpha, shot.alpha]) {
                expect(alpha).toBeGreaterThan(0)
                expect(alpha).toBeLessThan(1)
            }
        }
        if (end === "render") {
            scene.events.emit("render")
            advance(3)
            expect(orb.destroyed).toBe(true)
            expect(shot.alpha).toBe(1)
        }
        if (end === "round") game.disposeRoundResources()
        else scene.world.overlap(enemies, target)
        expect(target.damageTaken).toHaveLength(end === "round" ? 0 : fireballs.length)
        expectFullyReleased(scenario)
    })

    it("crossfades at the moving core and releases the radial sprite after takeoff", () => {
        const scenario = createBanguelaScenario()
        const { scene, enemies, target } = scenario
        const { orbs, fireballs } = preparedResources(scene)
        scene.frame(Math.max(...scene.time.timers.map(t => t.due)))
        for (const distance of [0, 8, 24, 64]) {
            const previous = fireballs.map(p => p.alpha)
            for (const p of fireballs) p.setPosition(p.startX, p.startY - distance)
            scene.events.emit("postupdate")
            for (const [i, p] of fireballs.entries()) {
                const orb = orbs[i]
                if (distance > 0) expect(p.alpha).toBeGreaterThan(previous[i])
                if (distance === 64) {
                    expect(p.alpha).toBe(1)
                    expect(orb.destroyed).toBe(true)
                } else {
                    expect(orb).toMatchObject({ active: true, visible: true, x: p.x, y: p.y })
                    expect(orb.alpha).toBeGreaterThan(0)
                    expect(p.alpha).toBeLessThan(1)
                    expect(orb.alpha + p.alpha).toBeGreaterThanOrEqual(1)
                }
            }
            scene.events.emit("render")
        }
        scene.world.overlap(enemies, target)
        expectFullyReleased(scenario)
    })

    it("fires every orb at a valid target and hands each fireball to its own lifecycle", () => {
        const scenario = createBanguelaScenario()
        const { scene, enemies, target, baseline } = scenario
        const { orbs, fireballs } = preparedResources(scene)

        runTimers(scene, orbs)

        expect(orbs.every((orb) => (orb as { destroyed: boolean }).destroyed)).toBe(true)
        expect(fireballs.every((fireball) => fireball.active && fireball.visible && fireball.body.velocity.x > 0)).toBe(true)
        for (const shot of fireballs) expect([shot.scaleX, shot.scaleY]).toEqual([0.65, 0.65])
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
