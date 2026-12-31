import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { formatBytes, formatMetric, metricHint, UNAVAILABLE_LABEL, ESTIMATED_PREFIX } from "../../src/ui/DebugMenu/performanceFormat"
import { estimated, measured, unavailable } from "../../src/game/systems/Performance/PerformanceMetrics"

const root = process.cwd()
const read = (path: string) => readFileSync(join(root, path), "utf8")

describe("performance metric formatting", () => {
    it("never shows a number for unavailable metrics", () => {
        expect(formatMetric(unavailable("not exposed"), "bytes")).toBe(UNAVAILABLE_LABEL)
        expect(formatMetric(undefined, "ms")).toBe(UNAVAILABLE_LABEL)
        expect(metricHint(unavailable("not exposed"))).toBe("not exposed")
    })

    it("marks estimates and keeps measured values plain", () => {
        expect(formatMetric(estimated(2048), "bytes").startsWith(ESTIMATED_PREFIX)).toBe(true)
        expect(formatMetric(measured(2048), "bytes").startsWith(ESTIMATED_PREFIX)).toBe(false)
        expect(metricHint(estimated(1, "w×h×4"))).toContain("estimated")
    })

    it("scales byte units", () => {
        expect(formatBytes(512)).toContain("B")
        expect(formatBytes(1024 * 1024)).toContain("MB")
    })
})

describe("performance monitor wiring", () => {
    it("adds the monitor switch to the debug menu", () => {
        const source = read("src/ui/DebugMenu/DebugMenu.tsx")
        expect(source).toContain("<DebugPerformance game={game} />")
    })

    it("mounts the floating panel outside the debug menu popper", () => {
        const ui = read("src/ui/Ui.tsx")
        expect(ui).toContain("<PerformancePanel game={game} />")
        expect(read("src/ui/DebugMenu/DebugMenu.tsx")).not.toContain("PerformancePanel")
    })

    it("reads monitor state through useSyncExternalStore and unsubscribes", () => {
        expect(read("src/ui/DebugMenu/usePerformanceTools.ts")).toContain('from "../hooks/useSceneStore"')
        const hooks = read("src/ui/hooks/useSceneStore.ts")
        expect(hooks).toContain("useSyncExternalStore")
        expect(hooks).toContain('EventBus.off("game-ready"')
        expect(hooks).toContain("unsubscribeStore()")
    })

    it("lets only the panel receive pointer events and renders nothing while disabled", () => {
        // Hit-testing is not available in Node; the real overlay behaviour still needs a browser check.
        const panel = read("src/ui/DebugMenu/PerformancePanel.tsx")
        expect(panel).toContain('pointerEvents: "auto"')
        expect(panel).toContain("if (!monitor.enabled) return null")
        expect(read("src/ui/Ui.tsx")).toContain('pointerEvents: "none"')
    })

    it("creates the monitor in Game.create and disposes it with the scene bindings", () => {
        const game = read("src/game/scenes/Game.ts")
        const create = game.slice(game.indexOf("    create() {"), game.indexOf("    disposeSceneBindings() {"))
        const dispose = game.slice(game.indexOf("    disposeSceneBindings() {"), game.indexOf("    private resetRuntimeRunState() {"))

        expect(create).toContain("new PerformanceMonitor(")
        expect(create).toContain("new SoakRunner(")
        expect(create.indexOf("this.installPhysicsTiming()")).toBeLessThan(create.indexOf("EventBus.on("))
        expect(dispose).toContain("this.performanceMonitor?.dispose()")
        expect(dispose).toContain("this.soakRunner?.dispose()")
    })

    it("installs physics timing first and removes it on shutdown and destroy", () => {
        const game = read("src/game/scenes/Game.ts")
        const install = game.slice(game.indexOf("    protected installPhysicsTiming() {"), game.indexOf("    private hasLivePlayerTeam() {"))

        expect(game.indexOf("this.installPhysicsTiming()")).toBeLessThan(game.indexOf("this.createBackground()"))
        // Lifecycle cleanup behaviour itself is covered in PerformanceMonitor.test.ts (bindLifecycle).
        expect(install).toContain("dispatcher.bindLifecycle(this.sys.events")
    })

    it("keeps the soak, crowd and Rodolfo debug sessions out of rewards, milestones and the run history", () => {
        const game = read("src/game/scenes/Game.ts")
        expect(game).toContain("return Boolean(this.soakSession || this.crowdSession || this.rodolfoDemo || this.tideDemo)")
        const progression = read("src/game/systems/Run/RunProgression.ts")
        expect(progression).toContain("if (!host.isDebugSessionActive()) {\n            grantVictoryLoot(")
        for (const method of ["handleEnemiesAugments() {", "handleAugmentsFloor() {", "handleArtifactsFloor() {", "saveRecord() {"]) {
            const body = game.slice(game.indexOf(`    ${method}`), game.indexOf(`    ${method}`) + 200)
            expect(body).toContain("if (this.isDebugSessionActive()) return")
        }
    })

    it("publishes the rehydrated progress to mounted overlays after every create (scene restart)", () => {
        const game = read("src/game/scenes/Game.ts")
        const create = game.slice(game.indexOf("    create() {"), game.indexOf("    disposeSceneBindings() {"))

        expect(create.indexOf("this.loadRun(saved)")).toBeGreaterThan(-1)
        expect(create.indexOf("this.emitProgress()")).toBeGreaterThan(create.indexOf("this.loadRun(saved)"))
        expect(read("src/ui/hooks/usePlayerProgress.ts")).toContain('EventBus.on("load-progress"')
    })

    it("announces the round outcome before rewards or penalties change the floor", () => {
        const game = read("src/game/scenes/Game.ts")
        const flow = read("src/game/systems/Run/RoundFlow.ts")
        const resolve = flow.slice(flow.indexOf("    private resolve(token: number): void {"))

        expect(game).toContain("this.events.emit(ROUND_RESOLVED_EVENT, outcome)")
        expect(resolve.indexOf('this.host.roundResolved("victory")')).toBeGreaterThan(-1)
        expect(resolve.indexOf('this.host.roundResolved("victory")')).toBeLessThan(resolve.indexOf("this.host.onVictory("))
        expect(resolve.indexOf('this.host.roundResolved("defeat")')).toBeLessThan(resolve.indexOf("this.host.onDefeat()"))
    })

    it("locks manual run commands while a soak runs", () => {
        const menu = read("src/ui/DebugMenu/DebugMenu.tsx")
        const controls = menu.slice(menu.indexOf('component="fieldset"'), menu.indexOf("<DebugPerformance"))

        expect(controls).toContain("disabled={soakRunning}")
        for (const control of ["resetGame", "resetRound", "<DebugFloor", "<DebugGold", "<DebugCharacter", "<DebugItems"]) {
            expect(controls).toContain(control)
        }
        expect(read("src/game/scenes/Game.ts")).toContain("return requestManualRoundStart(this)")
        expect(read("src/game/systems/ManualRoundStart.ts")).toContain('host.state === "idle" && !host.isDebugSessionActive()')
        expect(menu).toContain('soakStatus === "running" || crowdStatus === "running"')
    })

    it("shares the run storage keys with the main menu", () => {
        const menu = read("src/ui/MainMenu/MainMenu.tsx")
        expect(menu).toContain('import { RUN_STORAGE_KEYS } from "../../game/tools/RunStorage"')
        expect(menu).not.toMatch(/const RUN_STORAGE_KEYS =/)
    })
})
