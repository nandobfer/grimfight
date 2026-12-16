import { describe, expect, it } from "vitest"
import { RoundFlow, RoundFlowHost, RoundOutcome, RoundState } from "../../src/game/systems/Run/RoundFlow"
import { BattleTimer, defaultBattleTimerOptions } from "../../src/game/systems/BattleTimer"

/** Scene side of the round cycle: records what the flow asks for, defers like a 0 ms timer. */
function createHost() {
    const deferred: Array<() => void> = []
    const log: string[] = []
    const host = {
        state: "idle" as RoundState,
        timer: new BattleTimer(defaultBattleTimerOptions),
        enemyWiped: false,
        playerWiped: false,
        speedApplied: 0,
        victories: [] as boolean[],
        defeats: 0,
        resolved: [] as RoundOutcome[],
        setState(state: RoundState) {
            host.state = state
            log.push(`state:${state}`)
        },
        battleTimer: () => host.timer,
        applySpeed: () => void (host.speedApplied += 1),
        updateTimerHud: () => undefined,
        prepareBattle: () => void log.push("prepare"),
        defer: (callback: () => void) => void deferred.push(callback),
        flushRoundTotals: () => void log.push("flush"),
        isEnemyWiped: () => host.enemyWiped,
        isPlayerWiped: () => host.playerWiped,
        roundResolved: (outcome: RoundOutcome) => {
            host.resolved.push(outcome)
            log.push(`resolved:${outcome}`)
        },
        onVictory: (fast: boolean) => {
            host.victories.push(fast)
            log.push("victory")
        },
        onDefeat: () => {
            host.defeats += 1
            log.push("defeat")
        },
    }
    const runDeferred = () => {
        for (const callback of deferred.splice(0)) callback()
    }
    return { host: host as typeof host & RoundFlowHost, log, deferred, runDeferred }
}

describe("RoundFlow", () => {
    it("starts a battle from preparation: teams prepared before entering fighting, timer running", () => {
        const { host, log } = createHost()
        const flow = new RoundFlow(host)

        expect(flow.canPrepare()).toBe(true)
        expect(flow.start()).toBe(true)

        expect(host.state).toBe("fighting")
        expect(log.indexOf("prepare")).toBeLessThan(log.indexOf("state:fighting"))
        expect(host.timer.isRunning).toBe(true)
        expect(flow.canPrepare()).toBe(false)
        // a battle is never started twice
        expect(flow.start()).toBe(false)
        expect(flow.startedRounds).toBe(1)
    })

    it("leaves fighting at once and resolves a victory once, after the frame, with the totals first", () => {
        const { host, log, runDeferred } = createHost()
        const flow = new RoundFlow(host)
        flow.start()
        host.enemyWiped = true

        flow.requestEnd()
        flow.requestEnd()
        expect(host.state).toBe("idle")
        expect(host.victories).toEqual([])

        runDeferred()
        runDeferred()

        expect(host.victories).toHaveLength(1)
        expect(host.resolved).toEqual(["victory"])
        expect(log.indexOf("flush")).toBeLessThan(log.indexOf("resolved:victory"))
        expect(log.indexOf("resolved:victory")).toBeLessThan(log.indexOf("victory"))
        expect(flow.isEnding).toBe(false)
    })

    it("resolves a defeat once", () => {
        const { host, runDeferred } = createHost()
        const flow = new RoundFlow(host)
        flow.start()
        host.playerWiped = true

        flow.requestEnd()
        runDeferred()

        expect(host.defeats).toBe(1)
        expect(host.victories).toEqual([])
        expect(host.resolved).toEqual(["defeat"])
    })

    it("treats both sides wiped as a victory (the enemy side is checked first)", () => {
        const { host, runDeferred } = createHost()
        const flow = new RoundFlow(host)
        flow.start()
        host.enemyWiped = true
        host.playerWiped = true

        flow.requestEnd()
        runDeferred()

        expect(host.resolved).toEqual(["victory"])
        expect(host.defeats).toBe(0)
    })

    it("does nothing outside a battle", () => {
        const { host, deferred } = createHost()
        const flow = new RoundFlow(host)

        flow.requestEnd()

        expect(deferred).toHaveLength(0)
        expect(host.state).toBe("idle")
    })

    it("rewards a victory within the battle time as fast, and not one reached in overtime", () => {
        const fast = createHost()
        const fastFlow = new RoundFlow(fast.host)
        fastFlow.start()
        fast.host.enemyWiped = true
        fastFlow.requestEnd()
        fast.runDeferred()
        expect(fast.host.victories).toEqual([true])

        const slow = createHost()
        const slowFlow = new RoundFlow(slow.host)
        slowFlow.start()
        const speedBefore = slow.host.speedApplied
        // the battle goes on past its time: overtime speeds the game up instead of ending it
        while (!slow.host.timer.isExpired) slowFlow.tick(defaultBattleTimerOptions.durationMs / 4)
        expect(slow.host.state).toBe("fighting")
        expect(slow.host.speedApplied).toBeGreaterThan(speedBefore)
        expect(slow.host.timer.speedMultiplier).toBeGreaterThan(1)
        slow.host.enemyWiped = true
        slowFlow.requestEnd()
        slow.runDeferred()

        expect(slow.host.victories).toEqual([false])
        // the game speed is back to normal after the battle
        expect(slow.host.timer.speedMultiplier).toBe(1)
    })

    it("does not advance the battle timer outside combat", () => {
        const { host } = createHost()
        const flow = new RoundFlow(host)

        flow.tick(defaultBattleTimerOptions.durationMs * 2)

        expect(host.timer.isExpired).toBe(false)
    })

    it("drops a pending resolution when the floor is reset, the run restarts or the scene restarts", () => {
        for (const drop of ["reset", "abandonPending"] as const) {
            const { host, runDeferred } = createHost()
            const flow = new RoundFlow(host)
            flow.start()
            host.enemyWiped = true
            flow.requestEnd()

            flow[drop]()
            runDeferred()

            expect(host.victories, drop).toEqual([])
            expect(flow.isEnding, drop).toBe(false)
        }
    })

    it("a late resolution of the previous battle never resolves the next one", () => {
        const { host, deferred } = createHost()
        const flow = new RoundFlow(host)
        flow.start()
        host.enemyWiped = true
        flow.requestEnd()
        const stale = deferred.splice(0)

        // debug restart, then a new battle starts and is still going
        flow.reset()
        host.enemyWiped = false
        flow.start()
        for (const callback of stale) callback()

        expect(host.victories).toEqual([])
        expect(host.state).toBe("fighting")
    })

    it("refuses a new battle and the preparation while the last battle waits for its resolution", () => {
        const { host, runDeferred } = createHost()
        const flow = new RoundFlow(host)
        flow.start()
        host.enemyWiped = true
        flow.requestEnd()

        // the state is already idle, but the outcome was not applied yet
        expect(host.state).toBe("idle")
        expect(flow.canPrepare()).toBe(false)
        expect(flow.start()).toBe(false)
        expect(host.state).toBe("idle")

        runDeferred()

        expect(host.victories).toHaveLength(1)
        expect(flow.canPrepare()).toBe(true)
        expect(flow.start()).toBe(true)
    })

    it("keeps preparation locked for the whole battle", () => {
        const { host, runDeferred } = createHost()
        const flow = new RoundFlow(host)
        flow.start()

        for (let frame = 0; frame < 10; frame++) {
            flow.tick(16)
            expect(flow.canPrepare()).toBe(false)
        }

        host.playerWiped = true
        flow.requestEnd()
        runDeferred()
        expect(flow.canPrepare()).toBe(true)
    })
})
