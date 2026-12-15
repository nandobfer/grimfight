/**
 * Connects the Phaser-free SoakRunner to the live Game scene.
 */

import type { Game } from "../../scenes/Game"
import { backupRunStorage, restoreRunStorage, RunStorageBackup, setRunStorageWritesSuspended } from "../../tools/RunStorage"
import { reseedForSoak } from "./SoakSeed"
import type { PerformanceSnapshot } from "./PerformanceMetrics"
import { ROUND_RESOLVED_EVENT, SoakEnvironment, SoakGamePort, SoakOutcome } from "./SoakRunner"
import { version as appVersion } from "../../../../package.json"

export class GameSoakPort implements SoakGamePort {
    private readonly scene: Game
    /** Phaser RND state before the soak, restored when it ends. */
    private randomStateBeforeSoak?: string

    constructor(scene: Game) {
        this.scene = scene
    }

    isIdle(): boolean {
        return this.scene.state === "idle"
    }

    isFighting(): boolean {
        return this.scene.state === "fighting"
    }

    currentFloor(): number {
        return this.scene.floor
    }

    backupStorage(): RunStorageBackup {
        return backupRunStorage(localStorage)
    }

    restoreStorage(backup: RunStorageBackup): void {
        restoreRunStorage(localStorage, backup)
    }

    beginSession(baseFloor: number): void {
        setRunStorageWritesSuspended(true)
        this.randomStateBeforeSoak = Phaser.Math.RND.state()
        this.scene.soakSession = { baseFloor }
    }

    endSession(resumeWrites: boolean): void {
        this.scene.soakSession = undefined
        if (this.randomStateBeforeSoak !== undefined) Phaser.Math.RND.state(this.randomStateBeforeSoak)
        this.randomStateBeforeSoak = undefined
        if (resumeWrites) setRunStorageWritesSuspended(false)
    }

    prepareRound(baseFloor: number): void {
        this.scene.refillLivesForSoak()
        // Always rebuild (also before the first round) from the same seed, so every round
        // fights the same encounter with the same enemy items.
        reseedForSoak(Phaser.Math.RND, baseFloor)
        this.scene.rebuildFloorForSoak(baseFloor)
    }

    startRound(): void {
        this.scene.startRound()
    }

    forceOutcome(outcome: SoakOutcome): void {
        this.scene.forceSoakOutcome(outcome)
    }

    enableMonitor(): void {
        this.scene.performanceMonitor.enable()
    }

    capture(): PerformanceSnapshot {
        return this.scene.performanceMonitor.capture()
    }

    resetFrameWindow(): void {
        this.scene.performanceMonitor.resetFrameWindow()
    }

    reloadScene(): void {
        this.scene.scene.restart()
    }

    onRoundResolved(listener: (outcome: SoakOutcome) => void): () => void {
        this.scene.events.on(ROUND_RESOLVED_EVENT, listener)
        return () => {
            this.scene.events.off(ROUND_RESOLVED_EVENT, listener)
        }
    }

    schedule(delayMs: number, callback: () => void): () => void {
        const timer = this.scene.time.delayedCall(Math.max(0, delayMs), callback)
        return () => timer.remove(false)
    }

    environment(): SoakEnvironment {
        const renderer = this.scene.game.renderer
        return {
            appVersion,
            renderer: renderer?.type === Phaser.WEBGL ? "WebGL" : renderer?.type === Phaser.CANVAS ? "Canvas" : "unknown",
            devicePixelRatio: typeof window === "undefined" ? null : window.devicePixelRatio,
            userAgent: typeof navigator === "undefined" ? null : navigator.userAgent,
        }
    }

    isoNow(): string {
        return new Date().toISOString()
    }
}
