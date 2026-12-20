import { describe, expect, it, vi } from "vitest"
import { FakeEmitter, FakeGroup, FakeScene } from "../support/fakePhaser"
import { ArcadeWorldMirror } from "../support/phaserTimingMirrors"
import { applyPhysicsTimeScale } from "../../src/game/systems/PhysicsSpeedTransition"

vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
vi.mock("../../src/game/objects/StatusEffect/Freeze", () => ({ Freeze: class { start() {} } }))

// The creature, item and monster registries import each other; load them in an order that resolves the cycles.
await import("../../src/game/creature/classes/Banguela")
await import("../../src/game/systems/Items/ItemRegistry")
await import("../../src/game/creature/monsters/MonsterRegistry")
const { Blizzard } = await import("../../src/game/fx/Blizzard")
const { Dot } = await import("../../src/game/objects/StatusEffect/Dot")
const { Hot } = await import("../../src/game/objects/StatusEffect/Hot")
const { DranhoChannelController, DRANHO_CHANNEL_TICK_MS } = await import("../../src/game/creature/classes/DranhoChannel")
const { calculateResourceRegen } = await import("../../src/game/creature/CreatureResources")
const { isRagnarosLavaRetaliationReady, RAGNAROS_LAVA_RETALIATION_COOLDOWN_MS } = await import(
    "../../src/game/creature/classes/RagnarosLavaRetaliation"
)
const { defaultBattleTimerOptions } = await import("../../src/game/systems/BattleTimer")

/**
 * Scenario fixtures (not game balance): periods and durations of the controlled sequence.
 * Expectations are derived from them, never copied.
 */
const SEQUENCE = {
    dotTickRate: 300,
    dotDuration: 2_100,
    hotTickRate: 400,
    hotDuration: 2_000,
    manaPerSecond: 7,
    stormDuration: 1_700,
    summonDelay: 1_300,
    simulatedMs: 3_000,
    bodyVelocity: 80,
}
const OVERTIME = defaultBattleTimerOptions.overtimeSpeedMultiplier
const RATES = [60, 144] as const
const SPEEDS = [1, OVERTIME] as const

class FakeUnit extends FakeEmitter {
    active = true
    canBeTargeted = true
    health = 1
    statusEffects = new Set<{ update(delta: number): void }>()
    damage = 0
    damageHits = 0
    healing = 0
    healingHits = 0
    team?: FakeGroup

    constructor(readonly scene: FakeScene) {
        super()
    }
    takeDamage(value: number) {
        this.damage += value
        this.damageHits++
    }
    heal(value: number) {
        this.healing += value
        this.healingHits++
    }
    calculateDamage(value: number) {
        return { value, crit: false }
    }
}

interface SequenceResult {
    damageHits: number
    healingHits: number
    /** Lifetime the heal-over-time effect gave itself (it may extend the requested duration). */
    hotLifetime: number
    channelTicks: number
    mana: number
    stormExpiredAt?: number
    summonedAt?: number
    maxStep: number
    displacement: number
    physicsStepMs: number
    /** Combat time when the sequence stopped (the first frame at or past the target instant). */
    simulatedMs: number
}

interface SequenceOptions {
    speed: number
    hz: number
    /** Combat time at which the speed switches to `switchTo`. */
    switchAt?: number
    switchTo?: number
    /** Combat time at which the game pauses for `pauseFrames` frames (no frame is delivered). */
    pauseAt?: number
    pauseFrames?: number
}

/**
 * Runs the controlled sequence until the same simulated instant. Each frame mirrors the
 * scene loop: the combat clock advances (Game, PRE_UPDATE), timers fire and scene listeners
 * run (Blizzard), then creatures update with the combat delta (CreatureGroup.preUpdate):
 * status effects, mana regen and Dranho's channel.
 */
function runSequence(options: SequenceOptions): SequenceResult {
    const scene = new FakeScene()
    scene.setGameSpeed(options.speed)
    const rawFrame = 1000 / options.hz
    // Arcade body on the World.update mirror; the scale changes at the frame boundary, as in Game.
    const world = new ArcadeWorldMirror()
    applyPhysicsTimeScale(world, 1 / options.speed)
    const body = world.addBody(SEQUENCE.bodyVelocity)

    const caster = new FakeUnit(scene)
    const enemies = Object.assign(new FakeGroup(), { minions: new FakeGroup() })
    const victim = Object.assign(new FakeUnit(scene), { team: enemies })
    const stormTarget = Object.assign(new FakeUnit(scene), { team: enemies })
    enemies.add(victim)
    const ally = new FakeUnit(scene)
    Object.assign(caster, { abilityName: "Sequence", getEnemyTeam: () => enemies, stopChanneling: () => undefined })

    new Dot({
        abilityName: "Sequence",
        damageType: "poison",
        duration: SEQUENCE.dotDuration,
        tickDamage: 1,
        tickRate: SEQUENCE.dotTickRate,
        target: victim as never,
        user: caster as never,
    }).start()
    const hot = new Hot({
        abilityName: "Sequence",
        duration: SEQUENCE.hotDuration,
        tickRate: SEQUENCE.hotTickRate,
        value: 1,
        valueType: "perTick",
        target: ally as never,
        user: caster as never,
    })
    hot.start()
    const storm = new Blizzard(caster as never, stormTarget as never, 1, 1, SEQUENCE.stormDuration, 0)
    scene.world.overlap(enemies, victim)

    const result: SequenceResult = {
        damageHits: 0,
        healingHits: 0,
        hotLifetime: hot.duration,
        channelTicks: 0,
        mana: 0,
        maxStep: 0,
        displacement: 0,
        physicsStepMs: world._frameTimeMS,
        simulatedMs: 0,
    }
    scene.time.delayedCall(SEQUENCE.summonDelay, () => (result.summonedAt = scene.combatClock.nowMs))

    const channel = new DranhoChannelController<FakeUnit>()
    const channelHooks = {
        dealDamage: () => result.channelTicks++,
        isCurrentTarget: () => true,
        isCasterAlive: () => true,
    }

    let switched = false
    let paused = false
    while (scene.combatClock.nowMs < SEQUENCE.simulatedMs) {
        if (options.switchAt !== undefined && !switched && scene.combatClock.nowMs >= options.switchAt) {
            switched = true
            scene.setGameSpeed(options.switchTo ?? options.speed)
            applyPhysicsTimeScale(world, 1 / (options.switchTo ?? options.speed))
        }
        if (options.pauseAt !== undefined && !paused && scene.combatClock.nowMs >= options.pauseAt) {
            // Paused: Phaser delivers no frame, so neither the clock nor any rule moves.
            paused = true
            const before = scene.combatClock.nowMs
            for (let i = 0; i < (options.pauseFrames ?? 0); i++) expect(scene.combatClock.nowMs).toBe(before)
        }

        scene.frame(rawFrame)
        world.update(0, rawFrame)
        const delta = scene.combatClock.frameDeltaMs
        result.maxStep = Math.max(result.maxStep, delta)
        for (const unit of [victim, ally]) for (const effect of [...unit.statusEffects]) effect.update(delta)
        result.mana += calculateResourceRegen(SEQUENCE.manaPerSecond, delta)
        channel.advance(caster, delta, channelHooks)
        if (result.stormExpiredAt === undefined && !storm.active) result.stormExpiredAt = scene.combatClock.nowMs
    }

    result.damageHits = victim.damageHits
    result.healingHits = ally.healingHits
    result.displacement = body.position
    result.physicsStepMs = world._frameTimeMS
    result.simulatedMs = scene.combatClock.nowMs
    result.mana = Math.round(result.mana * 1e6) / 1e6
    return result
}

/**
 * Pulses owed by a periodic effect that pulses on application and at every whole period strictly
 * inside its lifetime (the pulse due at the very end belongs to an effect that already ended).
 */
function expectedPulses(duration: number, tickRate: number, until: number) {
    const epsilon = 1e-9
    const last = until >= duration ? Math.ceil(duration / tickRate - epsilon) - 1 : Math.floor(until / tickRate + epsilon)
    return 1 + last
}

/** The body moved exactly as far as the combat clock allows, minus at most one physics step in progress. */
function expectDisplacementOnClock(result: SequenceResult) {
    const moved = (result.displacement / SEQUENCE.bodyVelocity) * 1000
    expect(moved).toBeLessThanOrEqual(result.simulatedMs + 1e-6)
    expect(result.simulatedMs - moved).toBeLessThan(result.physicsStepMs * Math.max(...SPEEDS, OVERTIME) + 1e-6)
}

/** Same position at the same simulated instant, within one step of each run. */
function expectSamePosition(result: SequenceResult, reference: SequenceResult) {
    const perMs = SEQUENCE.bodyVelocity / 1000
    const atReferenceInstant = result.displacement - (result.simulatedMs - reference.simulatedMs) * perMs
    const tolerance = (Math.max(result.maxStep, reference.maxStep) + result.physicsStepMs * OVERTIME) * perMs
    expect(Math.abs(atReferenceInstant - reference.displacement)).toBeLessThanOrEqual(tolerance)
}

const scenarios = RATES.flatMap((hz) => SPEEDS.map((speed) => ({ hz, speed })))

describe("combat speed parity", () => {
    const reference = runSequence({ speed: 1, hz: 60 })

    it.each(scenarios)("matches the reference at the same simulated instant ($hz Hz, speed $speed)", ({ hz, speed }) => {
        const result = runSequence({ hz, speed })
        const tolerance = Math.max(result.maxStep, reference.maxStep)

        expect(Math.abs(result.damageHits - reference.damageHits)).toBeLessThanOrEqual(1)
        expect(Math.abs(result.healingHits - reference.healingHits)).toBeLessThanOrEqual(1)
        expect(Math.abs(result.channelTicks - reference.channelTicks)).toBeLessThanOrEqual(1)
        expect(Math.abs(result.mana - reference.mana)).toBeLessThanOrEqual(calculateResourceRegen(SEQUENCE.manaPerSecond, tolerance))
        expect(Math.abs(result.stormExpiredAt! - reference.stormExpiredAt!)).toBeLessThanOrEqual(tolerance)
        expect(Math.abs(result.summonedAt! - reference.summonedAt!)).toBeLessThanOrEqual(tolerance)
        expectDisplacementOnClock(result)
        expectSamePosition(result, reference)
    })

    it.each(scenarios)("pulses as designed by the effect's own period and duration ($hz Hz, speed $speed)", ({ hz, speed }) => {
        const result = runSequence({ hz, speed })

        expect(result.healingHits).toBe(expectedPulses(result.hotLifetime, SEQUENCE.hotTickRate, SEQUENCE.simulatedMs))
        expect(Math.abs(result.channelTicks - Math.floor(SEQUENCE.simulatedMs / DRANHO_CHANNEL_TICK_MS))).toBeLessThanOrEqual(1)
        // Rules and timers share the combat clock: the timer fires within one step of its delay.
        expect(result.summonedAt! - SEQUENCE.summonDelay).toBeGreaterThanOrEqual(0)
        expect(result.summonedAt! - SEQUENCE.summonDelay).toBeLessThanOrEqual(result.maxStep)
        expect(result.stormExpiredAt! - SEQUENCE.stormDuration).toBeGreaterThanOrEqual(0)
        expect(result.stormExpiredAt! - SEQUENCE.stormDuration).toBeLessThanOrEqual(result.maxStep)
    })

    it.each(RATES)("neither loses nor duplicates pulses when the speed changes and the game pauses mid-effect (%s Hz)", (hz) => {
        const changed = runSequence({
            hz,
            speed: 1,
            switchAt: SEQUENCE.dotDuration / 2,
            switchTo: OVERTIME,
            pauseAt: SEQUENCE.hotDuration / 3,
            pauseFrames: hz * 5,
        })
        const tolerance = Math.max(changed.maxStep, reference.maxStep)

        expect(Math.abs(changed.damageHits - reference.damageHits)).toBeLessThanOrEqual(1)
        expect(changed.healingHits).toBe(expectedPulses(changed.hotLifetime, SEQUENCE.hotTickRate, SEQUENCE.simulatedMs))
        expect(Math.abs(changed.channelTicks - reference.channelTicks)).toBeLessThanOrEqual(1)
        expect(Math.abs(changed.mana - reference.mana)).toBeLessThanOrEqual(calculateResourceRegen(SEQUENCE.manaPerSecond, tolerance))
        expect(Math.abs(changed.stormExpiredAt! - reference.stormExpiredAt!)).toBeLessThanOrEqual(tolerance)
        expectDisplacementOnClock(changed)
        expectSamePosition(changed, reference)
    })

    it("does not spend a combat cooldown while the game is paused", () => {
        const scene = new FakeScene()
        const rawFrame = 1000 / 144
        scene.frame(rawFrame)
        const usedAt = scene.combatClock.nowMs

        // A long pause in real time delivers no frame: the cooldown has not moved.
        expect(isRagnarosLavaRetaliationReady(scene.combatClock.nowMs, usedAt)).toBe(false)

        scene.setGameSpeed(OVERTIME)
        let frames = 0
        while (!isRagnarosLavaRetaliationReady(scene.combatClock.nowMs, usedAt)) {
            scene.frame(rawFrame)
            frames++
        }

        expect(scene.combatClock.nowMs - usedAt).toBeLessThan(RAGNAROS_LAVA_RETALIATION_COOLDOWN_MS + scene.combatClock.frameDeltaMs)
        // At a higher speed the cooldown is over in proportionally fewer real frames.
        expect(frames * rawFrame).toBeLessThan(RAGNAROS_LAVA_RETALIATION_COOLDOWN_MS)
    })
})
