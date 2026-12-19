import { afterEach, describe, expect, it, vi } from "vitest"
import { rockEngine } from "../support/rokmoraArena"
import { createCombatArena } from "../support/combatArena"
import { Rukia } from "../../src/game/creature/classes/Rukia"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { Game } from "../../src/game/scenes/Game"
import * as Encounter from "../../src/game/tools/Encounter"

vi.mock("../../src/game/ui/DamageNumbers", () => ({ showDamageText: vi.fn() }))

afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
})

function battle() {
    vi.useFakeTimers()
    const { Events, TweenManager } = rockEngine()
    const arena = createCombatArena()
    const { scene } = arena
    const events = new Events()
    Object.assign(scene, { events, sys: { events, game: scene.game } })
    scene.tweens = new TweenManager(scene)
    events.emit("start")
    Object.assign(scene.playerTeam, { damageChart: { reset() {}, flush() {}, plotDamage() {} } })
    const rukia = arena.addPlayer(new Rukia(scene, "blades"), 80, 240)
    rukia.boardX = rukia.x
    rukia.boardY = rukia.y
    const target = arena.addEnemy(MonsterRegistry.create("zombie", scene), 360, 80)
    const moves = vi.fn()
    rukia.on("move", moves)
    const hits = vi.spyOn(rukia, "onHit")
    const damage = vi.spyOn(target, "takeDamage")
    const points = vi.spyOn(target, "randomPointAround")
    const listeners = () => ["gamestate", "shutdown", "destroy"].map(key => events.listenerCount(key))
    const baseline = listeners()
    function tick() {
        vi.advanceTimersByTime(16)
        events.emit("update", Date.now(), 16)
    }
    function until(done: () => boolean) {
        for (let frame = 0; frame < 500 && !done(); frame++) tick()
        expect(done()).toBe(true)
    }
    function cast(enemy = target) {
        enemy.health = enemy.maxHealth = 100000
        rukia.target = enemy
        rukia.gainMana(rukia.maxMana / 2)
        expect(rukia.casting).toBe(false)
        rukia.gainMana(rukia.maxMana)
        expect(rukia.casting).toBe(true)
        expect(rukia.mana).toBe(0)
    }
    function expectStopped() {
        const snapshot = () => [rukia.x, rukia.y, moves.mock.calls.length, hits.mock.calls.length, damage.mock.calls.length]
        const before = snapshot()
        expect(rukia.casting).toBe(false)
        expect(rukia.manaLocked).toBe(false)
        for (let i = 0; i < 500; i++) tick()
        expect(snapshot()).toEqual(before)
        expect(scene.tweens.getTweensOf(rukia)).toHaveLength(0)
    }
    return { scene, arena, rukia, target, cast, until, expectStopped, moves, hits, damage, points, listeners, baseline }
}

describe("Frozen Blades round lifecycle (GRI-193)", () => {
    it.each(["victory", "defeat"] as const)("stays on the confirmed cell after %s mid-dash and casts again", outcome => {
        const { arena, scene, rukia, cast, until, expectStopped, listeners, baseline } = battle()
        // Restore the real outcome handlers; isolate rewards, offers, storage and enemy generation.
        Object.assign(scene, {
            onFloorDefeated: Game.prototype.onFloorDefeated,
            onPlayerDefeated: Game.prototype.onPlayerDefeated,
            isDebugSessionActive: () => true,
            saveProgress() {},
            handleEnemiesAugments() {},
            handleAugmentsFloor() {},
            handleArtifactsFloor() {},
        })
        Object.assign(scene.playerTeam, { grantFloorReward() {}, grantDefeatConsolation() {} })
        Object.defineProperty(scene, "arena", { value: undefined })
        vi.spyOn(Encounter, "generateEncounter").mockImplementation(() => ({
            monsters: [MonsterRegistry.create("zombie", scene)],
            isBoss: false,
        }))
        for (let round = 0; round < 3; round++) {
            if (round) expect(scene.startRound()).toBe(true)
            const enemy = scene.enemyTeam.getChildren()[0]
            enemy.teleportTo(360, 80)
            const points = vi.spyOn(enemy, "randomPointAround")
            const floor = scene.floor
            const lives = scene.playerLives
            cast(enemy)
            until(() => rukia.x !== rukia.boardX)
            expect(rukia.manaLocked).toBe(true)
            const selections = points.mock.calls.length
            scene.forceSoakOutcome(outcome)
            expect(scene.state).toBe("idle")
            arena.flushTimers()
            expect(scene.canPrepare()).toBe(true)
            expect(scene.floor).toBe(outcome === "victory" ? floor + 1 : floor)
            expect(scene.playerLives).toBe(outcome === "defeat" ? lives - 1 : lives)
            expect([rukia.x, rukia.y]).toEqual([80, 240])
            expectStopped()
            expect(points).toHaveBeenCalledTimes(selections)
            expect([rukia.x, rukia.y, rukia.boardX, rukia.boardY]).toEqual([80, 240, 80, 240])
            expect(listeners()).toEqual(baseline)
        }
    })

    it("cancels an already running return", () => {
        const { scene, rukia, cast, until, expectStopped, hits } = battle()
        cast()
        until(() => !rukia.casting)
        expect(hits).toHaveBeenCalledTimes(Rukia.abilityAttacksCount)
        expect(scene.tweens.getTweensOf(rukia)).toHaveLength(1)
        scene.resetFloor()
        expectStopped()
        expect([rukia.x, rukia.y]).toEqual([80, 240])
    })

    it("ends immediately on lethal physical damage, before cold damage and onHit", () => {
        const { scene, target, cast, until, damage, hits, expectStopped } = battle()
        cast()
        target.health = 1
        until(() => scene.state === "idle")
        expect(damage.mock.calls.map(call => call[2])).toEqual(["normal"])
        expect(hits).not.toHaveBeenCalled()
        expectStopped()
    })

    it.each(["before start", "dispose", "destroy unit", "shutdown", "destroy scene"])("cancels on %s", end => {
        const { scene, rukia, cast, until, expectStopped } = battle()
        cast()
        if (end !== "before start") until(() => rukia.x !== rukia.boardX)
        if (end === "before start") scene.changeState("idle")
        if (end === "dispose") scene.disposeRoundResources()
        if (end === "destroy unit") rukia.destroy()
        if (end === "shutdown") scene.events.emit("shutdown")
        if (end === "destroy scene") scene.events.emit("destroy")
        expectStopped()
    })

    it("refuses a late cast after the battle", () => {
        const { scene, rukia, points, expectStopped } = battle()
        scene.resetFloor()
        expect(rukia.castAbility()).toBe(false)
        expect(points).not.toHaveBeenCalled()
        expectStopped()
    })

    it("keeps the next cast locked when the previous return finishes", () => {
        const { scene, rukia, cast, until, moves, points, expectStopped } = battle()
        cast()
        // Dash destinations are selected at cast time; the return is selected on completion.
        const previousReturn = { x: 360, y: 120 }
        points.mockReturnValueOnce(previousReturn).mockReturnValue({ x: 420, y: 80 })
        until(() => !rukia.casting)
        cast()
        until(() => moves.mock.calls.some(([, x, y]) => x === previousReturn.x && y === previousReturn.y))
        expect(moves).toHaveBeenCalledWith(rukia, previousReturn.x, previousReturn.y)
        expect(rukia.casting).toBe(true)
        expect(rukia.manaLocked).toBe(true)
        scene.resetFloor()
        expectStopped()
    })

    it("returns to the original target once and releases the cast while still fighting", () => {
        const { scene, rukia, cast, until, moves, hits, points, expectStopped, listeners, baseline } = battle()
        cast()
        until(() => moves.mock.calls.length === Rukia.abilityAttacksCount + 1)
        expect(scene.state).toBe("fighting")
        expect(hits).toHaveBeenCalledTimes(Rukia.abilityAttacksCount)
        expect({ x: rukia.x, y: rukia.y }).toEqual(points.mock.results.at(-1)?.value)
        expectStopped()
        expect(listeners()).toEqual(baseline)
    })
})
