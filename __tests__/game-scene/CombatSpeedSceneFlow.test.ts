import { fxTextures } from '../support/fxTextures'
import { registerFixtureVisual } from "../support/fixtureVisual"
import { EventEmitter } from "node:events"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

// Real Game scene methods, real CreatureGroups (with the real CreatureGroup.preUpdate), real
// Monsters (Creature.update -> selfUpdate -> status effects), a real Dot, the real Creature.dashTo
// and the real death path (takeDamage -> die -> wipeCheck -> finishRound). Phaser is replaced by
// the permissive runtime stub, plus line-for-line mirrors of Arcade World.update and the
// TweenManager clock (support/phaserTimingMirrors), whose Phaser sources are guarded in
// CombatTimingTransitions.test.ts.
const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return { runtime }
})

vi.mock("phaser", () => {
    const runtime = phaser.runtime
    return new Proxy(
        { __esModule: true },
        {
            get: (target, key) => (key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key]),
            has: () => true,
        }
    )
})

import { Game } from "../../src/game/scenes/Game"
import { CreatureGroup } from "../../src/game/creature/CreatureGroup"
import { Monster } from "../../src/game/creature/monsters/Monster"
import { Dot } from "../../src/game/objects/StatusEffect/Dot"
import { BattleTimer, defaultBattleTimerOptions } from "../../src/game/systems/BattleTimer"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { permissive } from "../support/phaserRuntimeStub"
import { ArcadeWorldMirror, PHASER_EASES, TweenManagerMirror } from "../support/phaserTimingMirrors"

class TestMonster extends Monster {
    constructor(scene: Game, baseMaxHealth: number) {
        registerFixtureVisual("test-monster")
        super(scene, "test-monster")
        this.baseMaxHealth = baseMaxHealth
    }
}

/** Phaser Game double: pause/resume flip `isPaused` and emit the core events like Phaser.Game. */
class PhaserGameDouble {
    isPaused = false
    readonly events = new EventEmitter()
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

/** Phaser Clock: timers advance by the frame delta times `timeScale` (Clock.update). */
class ScaledClock {
    timeScale = 1
    now = 0
    private timers: { at: number; callback: () => void; removed: boolean }[] = []
    delayedCall(delay: number, callback: () => void) {
        const timer = { at: this.now + delay, callback, removed: false }
        this.timers.push(timer)
        return { remove: () => (timer.removed = true) }
    }
    update(rawDelta: number) {
        this.now += rawDelta * this.timeScale
        for (const timer of this.timers.filter((item) => !item.removed && item.at <= this.now)) {
            timer.removed = true
            timer.callback()
        }
    }
}

function createArena(hz: number, battleDurationMs: number) {
    // Wall clock: Date.now (faked by the suite) is what the TweenManager and TweenClockResync read.
    const now = () => Date.now()
    const advanceWall = (ms: number) => vi.setSystemTime(Date.now() + ms)
    const outcomes: string[] = []
    const world = new ArcadeWorldMirror()
    const tweens = new TweenManagerMirror(now)
    const time = new ScaledClock()
    const sys = { events: new EventEmitter() }
    const phaserGame = new PhaserGameDouble()
    const hud = { update: vi.fn() }

    const scene = permissive(Object.create(Game.prototype) as Game & Record<string, unknown>)
    Object.assign(scene, {
        state: "fighting",
        endingRound: false,
        manualGameSpeed: 1,
        fastVictory: false,
        floor: 1,
        combatClock: new CombatClock(),
        battleTimer: new BattleTimer({ ...defaultBattleTimerOptions, durationMs: battleDurationMs }),
        battleTimerHud: hud,
        grid: permissive({ worldToCell: () => undefined, updateCharacterCount() {} }),
        add: permissive({}),
        // Animation manager double: each key is created once (CreatureAnimationLibrary reads `exists`/`create`).
        anims: permissive({
            globalTimeScale: 1,
            exists: () => false,
            create: (config: { key: string }) => ({ key: config.key }),
        }),
        children: { list: [] },
        events: new EventEmitter(),
        sys,
        game: phaserGame,
        time,
        tweens,
        physics: permissive({ world }),
        perRoundFx: permissive({}),
        textures: fxTextures,
        onHitFx() {},
        onFloorDefeated: () => outcomes.push("victory"),
        onPlayerDefeated: () => outcomes.push("defeat"),
    })
    const wiring = scene as unknown as { installCombatClock(): void; installTweenClockResync(): void }
    wiring.installCombatClock()
    wiring.installTweenClockResync()

    const playerTeam = new CreatureGroup(scene, true) as CreatureGroup & { activeTraits: unknown[] }
    playerTeam.activeTraits = []
    const enemyTeam = new CreatureGroup(scene, true)
    Object.assign(scene, { playerTeam, enemyTeam })

    const raw = 1000 / hz
    /**
     * One Phaser frame (Systems.step), listeners in Phaser's registration order:
     * PRE_UPDATE (Game: pending physics scale + combat clock), then UPDATE: UpdateList (groups
     * receive Phaser's raw delta), Clock, TweenManager, Arcade World (dispatcher slot), game
     * listeners; then Scene.update (Game.update). A paused game delivers no frame.
     */
    const frame = () => {
        advanceWall(raw)
        if (phaserGame.isPaused) return
        const t = now()
        sys.events.emit("preupdate", t, raw)
        for (const group of [playerTeam, playerTeam.minions, enemyTeam, enemyTeam.minions]) group.preUpdate(t, raw)
        time.update(raw)
        tweens.update()
        world.update(t, raw)
        scene.events.emit("update", t, raw)
        scene.update(t, raw)
    }

    return { scene, playerTeam, enemyTeam, world, tweens, time, phaserGame, hud, outcomes, raw, frame, wait: advanceWall }
}

/** The installed Phaser's Expo.easeOut, the ease of Creature.dashTo (its value at the end is not exactly 1). */
const expoOut = PHASER_EASES["Expo.easeOut"]
const sineIn = PHASER_EASES["Sine.easeIn"]

describe("combat speed through the real scene, creatures and dash", () => {
    beforeEach(() => {
        vi.useFakeTimers({ toFake: ["Date"] })
        vi.setSystemTime(1_000_000)
    })
    afterEach(() => {
        vi.useRealTimers()
    })

    it('only changes the time scale of already created particle emitters', () => {
        const {scene} = createArena(60, defaultBattleTimerOptions.durationMs)
        scene.setManualGameSpeed(2)
        const physical = {type: 'ParticleEmitter', timeScale: 1}
        scene.children.list.push(physical as Phaser.GameObjects.Particles.ParticleEmitter)
        expect(physical.timeScale).toBe(1)
        scene.setManualGameSpeed(3)
        expect(physical.timeScale).toBe(scene.tweens.timeScale)
        expect(physical.timeScale).toBe(3)
        scene.setManualGameSpeed(1)
        expect(physical.timeScale).toBe(1)
    })

    it.each([60, 144])(
        "keeps pulses, dash position, physics and resolution on combat time through speed change, pause, overtime and a lethal hit (%s Hz)",
        (hz) => {
            // Scenario fixtures (not balance).
            const battleDurationMs = defaultBattleTimerOptions.durationMs / 10
            const DOT_TICK_MS = 250
            const DASH_MS = 600
            const DASH_DISTANCE = 300
            const PAUSE_MS = 300
            const VELOCITY = 90
            const manual = 2

            const arena = createArena(hz, battleDurationMs)
            const { scene, playerTeam, enemyTeam, world, tweens, phaserGame, outcomes, raw, frame } = arena
            const step = world._frameTimeMS

            const fighter = new TestMonster(scene, 1_000_000)
            playerTeam.add(fighter)
            fighter.refreshStats()
            fighter.setPosition(0, 0)
            const victim = new TestMonster(scene, 1_000_000)
            enemyTeam.add(victim)
            victim.refreshStats()
            victim.setPosition(5_000, 5_000)
            // Pathing/steering is outside this flow (it needs Phaser vector math); the units hold position.
            fighter.moveLocked = true
            victim.moveLocked = true
            const body = world.addBody(VELOCITY)

            let pulses = 0
            new Dot({
                abilityName: "Sequence",
                damageType: "poison",
                duration: battleDurationMs * 10,
                tickDamage: 1,
                tickRate: DOT_TICK_MS,
                target: victim,
                user: fighter,
                onTick: () => pulses++,
            }).start()

            // the battle timer starts the way RoundFlow.start starts it (teams stay as built)
            scene.battleTimer.start()
            ;(scene as unknown as { applyGameSpeed(): void }).applyGameSpeed()
            const start = scene.combatClock.nowMs
            const expectedPulses = () => 1 + Math.floor((scene.combatClock.nowMs - start) / DOT_TICK_MS)
            const expectInSync = () => {
                const combat = scene.combatClock.nowMs - start
                const moved = (body.position / VELOCITY) * 1000
                expect(moved).toBeLessThanOrEqual(combat + 1e-6)
                expect(combat - moved).toBeLessThan(step * scene.combatClock.speed + 1e-6)
                if (victim.active) expect(Math.abs(pulses - expectedPulses())).toBeLessThanOrEqual(1)
            }
            const runCombat = (combatMs: number) => {
                const until = scene.combatClock.nowMs + combatMs
                while (scene.combatClock.nowMs < until) {
                    frame()
                    expectInSync()
                }
            }

            runCombat(battleDurationMs / 8)
            // The real Dot is fed by CreatureGroup.preUpdate -> Creature.selfUpdate.
            expect(pulses).toBeGreaterThan(1)

            scene.setManualGameSpeed(manual)
            frame()
            expectInSync()

            // A real dash (tween on the creature) that spans a menu pause.
            const dashStartX = fighter.x
            const dashCompleted = vi.fn()
            fighter.dashTo(dashStartX + DASH_DISTANCE, fighter.y, dashCompleted, DASH_MS)
            const dashStart = scene.combatClock.nowMs
            runCombat(DASH_MS / 4)

            phaserGame.pause()
            const paused = { combat: scene.combatClock.nowMs, battle: scene.battleTimer.elapsedMs, x: fighter.x, pulses }
            for (let i = 0; i < Math.round(PAUSE_MS / raw); i++) frame()
            expect(scene.combatClock.nowMs).toBe(paused.combat)
            expect(scene.battleTimer.elapsedMs).toBe(paused.battle)
            expect(fighter.x).toBe(paused.x)
            expect(pulses).toBe(paused.pulses)
            phaserGame.resume()

            // First resumed frame: the creature moves one frame further along its dash, no more.
            frame()
            expectInSync()
            expect(scene.combatClock.nowMs - paused.combat).toBeCloseTo(raw * manual, 6)
            const since = scene.combatClock.nowMs - dashStart
            const tolerance = raw * manual * 2
            const lowest = dashStartX + DASH_DISTANCE * expoOut(Math.max(0, since - tolerance) / DASH_MS)
            const highest = dashStartX + DASH_DISTANCE * expoOut(Math.min(1, (since + tolerance) / DASH_MS))
            expect(fighter.x).toBeGreaterThanOrEqual(lowest - 1e-6)
            expect(fighter.x).toBeLessThanOrEqual(highest + 1e-6)
            expect(fighter.x).toBeLessThan(dashStartX + DASH_DISTANCE * expoOut(1))
            expect(dashCompleted).not.toHaveBeenCalled()
            expect(pulses - paused.pulses).toBeLessThanOrEqual(1)

            while (!scene.battleTimer.isExpired) {
                frame()
                expectInSync()
            }
            runCombat(battleDurationMs / 8)
            expect(scene.combatClock.speed).toBe(manual * defaultBattleTimerOptions.overtimeSpeedMultiplier)
            expect(tweens.tweens.every((tween) => tween.done)).toBe(true)
            // Phaser applies the eased end value to a property tween without forcing the destination.
            expect(fighter.x).toBeCloseTo(dashStartX + DASH_DISTANCE * expoOut(1), 9)
            expect(dashCompleted).toHaveBeenCalledTimes(1)

            // Lethal collision inside World.update: real takeDamage -> die -> wipeCheck -> finishRound.
            world.colliders.push(() => {
                if (victim.active) victim.takeDamage(victim.health * 1000 + 1e9, fighter, "physical", false, true, "Lethal")
            })
            let lethalChecked = false
            while (!lethalChecked) {
                let expectedSteps = 0
                let pending = world._elapsed + raw
                const msPerFrame = step * world.timeScale
                while (pending >= msPerFrame) {
                    pending -= msPerFrame
                    expectedSteps++
                }
                const wasAlive = victim.active
                frame()
                if (wasAlive && !victim.active) {
                    // The battle ended mid-loop; the frame kept the step size Arcade had read.
                    expect(world.stepsLastFrame).toBe(expectedSteps)
                    lethalChecked = true
                }
                expectInSync()
            }
            const pulsesAtDeath = pulses
            for (let i = 0; i < hz; i++) {
                frame()
                expectInSync()
            }
            scene.finishRound()
            for (let i = 0; i < hz / 4; i++) frame()

            expect(pulses).toBe(pulsesAtDeath)
            expect(dashCompleted).toHaveBeenCalledTimes(1)
            // The real death FX ran: its blood pool faded in through the tween clock to its eased end value.
            const bloodPool = tweens.tweens.find((tween) => "alpha" in tween.props)
            expect(bloodPool?.done).toBe(true)
            const poolAlpha = (bloodPool!.targets[0] as { alpha: number }).alpha
            expect(poolAlpha).toBeCloseTo(bloodPool!.props.alpha.to * sineIn(1), 9)
            expect(outcomes).toEqual(["victory"])
            expect(scene.state).toBe("idle")
            expect(scene.combatClock.speed).toBe(manual)
            expect(world.timeScale).toBeCloseTo(1 / manual)
            expect(arena.hud.update).toHaveBeenCalled()
        }
    )
})
