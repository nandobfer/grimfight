import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { canStartRoundManually, requestManualRoundStart } from "../../src/game/systems/ManualRoundStart"
import { CrowdGamePort, CrowdScenario, defaultCrowdScenarioConfig } from "../../src/game/systems/Performance/CrowdScenario"
import type { PerformanceSnapshot } from "../../src/game/systems/Performance/PerformanceMetrics"

/** Minimal scene: state, debug sessions and the transition to combat. */
function fakeScene() {
    const scene = {
        state: "idle" as "idle" | "fighting",
        crowdSession: undefined as unknown,
        fightingTransitions: 0,
        isDebugSessionActive: () => Boolean(scene.crowdSession),
        startRound: () => {
            scene.fightingTransitions += 1
            scene.state = "fighting"
        },
    }
    return scene
}

describe("manual round start gate", () => {
    it("starts in idle without a debug session, and only once", () => {
        const scene = fakeScene()
        expect(requestManualRoundStart(scene)).toBe(true)
        expect(requestManualRoundStart(scene)).toBe(false)
        expect(scene.fightingTransitions).toBe(1)
    })

    it("refuses while a debug session owns the run", () => {
        const scene = fakeScene()
        scene.crowdSession = { units: 25 }
        expect(canStartRoundManually(scene)).toBe(false)
        expect(requestManualRoundStart(scene)).toBe(false)
        expect(scene.fightingTransitions).toBe(0)
    })

    it("a click on fight during the crowd preparation does not start the fight; the scenario starts it once", () => {
        const scene = fakeScene()
        const timers: Array<{ at: number; run: () => void; cancelled: boolean }> = []
        let now = 0
        const port: CrowdGamePort = {
            isIdle: () => scene.state === "idle" && !scene.crowdSession,
            isFighting: () => scene.state === "fighting",
            beginSession: (config) => {
                scene.crowdSession = { units: config.units }
            },
            endSession: () => {
                scene.crowdSession = undefined
            },
            setup: () => {},
            startRound: () => scene.startRound(),
            aliveCounts: () => ({ player: 1, enemy: 1 }),
            enableMonitor: () => {},
            resetFrameWindow: () => {},
            capture: () => ({}) as PerformanceSnapshot,
            movementTotals: () => ({ strategy: "indexed", queries: 0, pairs: 0, rebuilds: 0, allocations: 0 }),
            trajectory: () => null,
            reloadScene: () => {},
            schedule: (delay, run) => {
                const timer = { at: now + delay, run, cancelled: false }
                timers.push(timer)
                return () => (timer.cancelled = true)
            },
            environment: () => ({ appVersion: "test", renderer: "Canvas", devicePixelRatio: 1, userAgent: null }),
            isoNow: () => "now",
        }
        const scenario = new CrowdScenario(port, { set: () => {} })
        expect(scenario.start()).toBe(true)

        // the player presses Space / clicks fight while the crowd settles in idle
        expect(requestManualRoundStart(scene)).toBe(false)
        expect(scene.fightingTransitions).toBe(0)

        now = defaultCrowdScenarioConfig.settleMs
        for (const timer of timers.filter((candidate) => !candidate.cancelled && candidate.at <= now)) {
            timer.cancelled = true
            timer.run()
        }
        expect(scene.fightingTransitions).toBe(1)
        expect(scene.state).toBe("fighting")
    })

    it("both manual entries go through the gate", () => {
        const root = resolve(__dirname, "../..")
        const game = readFileSync(resolve(root, "src/game/scenes/Game.ts"), "utf8")
        const buttons = readFileSync(resolve(root, "src/ui/GameStateButtons/GameStateButtons.tsx"), "utf8")
        const space = game.slice(game.indexOf("this.onKeySpace = () => {"), game.indexOf("this.onKeyEsc = () => {"))
        expect(space).toContain("this.requestStartRound()")
        expect(space).not.toContain("this.startRound()")
        expect(game).toContain("return requestManualRoundStart(this)")
        expect(buttons).toContain("props.game.requestStartRound()")
        expect(buttons).not.toContain("props.game.startRound()")
    })
})
