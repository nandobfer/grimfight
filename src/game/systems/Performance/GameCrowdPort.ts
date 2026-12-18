/**
 * Connects the Phaser-free CrowdScenario to the live Game scene.
 */

import type { Game } from "../../scenes/Game"
import type { Creature } from "../../creature/Creature"
import { CharacterRegistry } from "../../creature/CharacterRegistry"
import { MonsterRegistry } from "../../creature/monsters/MonsterRegistry"
import { RNG } from "../../tools/RNG"
import { setRunStorageWritesSuspended } from "../../tools/RunStorage"
import { CrowdArena, crowdLayout, crowdObstacles, crowdSeed, CrowdSpawn } from "../Movement/CrowdLayouts"
import { CrowdObstacle, TrajectorySummary, TrajectoryTracker } from "../Movement/TrajectoryTracker"
import type { CrowdAlive, CrowdGamePort, CrowdScenarioConfig } from "./CrowdScenario"
import { readGameMovementTotals } from "./GamePerformanceProbe"
import type { MovementCounterTotals, PerformanceSnapshot } from "./PerformanceMetrics"
import type { SoakEnvironment } from "./SoakRunner"
import { version as appVersion } from "../../../../package.json"

/** Fixed rosters cycled over the spawn points (mix of melee and ranged units). */
export const CROWD_PLAYER_ROSTER = ["maximus", "grok", "mordred", "laherce", "arthas"]
export const CROWD_ENEMY_ROSTER = ["skeleton", "zombie", "armored_skeleton", "skeleton_archer", "skeleton_assassin"]

/** Crowd units are made sturdy so the measured window keeps every unit fighting. */
export const CROWD_HEALTH_MULTIPLIER = 50

export class GameCrowdPort implements CrowdGamePort {
    private readonly scene: Game
    private randomStateBefore?: string
    private placements: Array<{ creature: Creature; spawn: CrowdSpawn }> = []
    private obstacles: CrowdObstacle[] = []
    private tracker?: TrajectoryTracker<Creature>

    constructor(scene: Game) {
        this.scene = scene
    }

    isIdle(): boolean {
        return this.scene.state === "idle" && !this.scene.soakSession && !this.scene.crowdSession && !this.scene.arenaDebug?.changing && this.scene.canPrepare?.() !== false && !this.scene.playerTeam?.getChildren().some(c=>c.merging)
    }

    isFighting(): boolean {
        return this.scene.state === "fighting"
    }

    beginSession(config: CrowdScenarioConfig): void {
        this.scene.arenaDebug?.checkpoint(this.scene)
        setRunStorageWritesSuspended(true)
        this.randomStateBefore = Phaser.Math.RND.state()
        this.scene.crowdSession = { units: config.units }
        this.scene.movementStrategy = config.strategy
    }

    endSession(resumeWrites: boolean): void {
        this.stopTracking()
        this.placements = []
        this.obstacles = []
        this.scene.crowdSession = undefined
        this.scene.movementStrategy = "indexed"
        if (this.randomStateBefore !== undefined) Phaser.Math.RND.state(this.randomStateBefore)
        this.randomStateBefore = undefined
        if (resumeWrites && !this.scene.arenaDebug?.active) setRunStorageWritesSuspended(false)
    }

    /** Board rectangle (inside the walls) the dispositions are laid out in. */
    arena(): CrowdArena {
        const geometry = this.scene.grid.geometry()
        return { left: geometry.left, top: geometry.top, width: geometry.cols * geometry.cellW, height: geometry.rows * geometry.cellH }
    }

    setup(config: CrowdScenarioConfig): void {
        const scene = this.scene
        Phaser.Math.RND.sow([`grimfight-crowd-${crowdSeed(config.layout, config.units)}`])

        scene.clearFloor()
        scene.playerTeam.clear(true, true)
        this.placements = []

        const spawns = crowdLayout(config.layout, config.units, this.arena())
        let playerIndex = 0
        let enemyIndex = 0

        // Same path as save hydration: no board-cell snapping, no merging of equal units
        // (it would shrink the crowd) and no saves while the crowd is added.
        scene.isHydratingSavedRun = true
        try {
            for (const spawn of spawns) {
                if (spawn.team === "player") {
                    const name = CROWD_PLAYER_ROSTER[playerIndex++ % CROWD_PLAYER_ROSTER.length]
                    const character = CharacterRegistry.create(name, scene, RNG.uuid(), spawn.x, spawn.y)
                    character.baseMaxHealth *= CROWD_HEALTH_MULTIPLIER
                    scene.playerTeam.add(character)
                    this.placements.push({ creature: character, spawn })
                } else {
                    const name = CROWD_ENEMY_ROSTER[enemyIndex++ % CROWD_ENEMY_ROSTER.length]
                    const monster = MonsterRegistry.create(name, scene)
                    monster.baseMaxHealth *= CROWD_HEALTH_MULTIPLIER
                    monster.boardX = spawn.x
                    monster.boardY = spawn.y
                    scene.enemyTeam.add(monster)
                    this.placements.push({ creature: monster, spawn })
                }
            }
        } finally {
            scene.isHydratingSavedRun = false
        }

        scene.enemyTeam.reset()
        scene.playerTeam.reset()
        this.place()
        this.buildObstacles(config)
    }

    /**
     * Real wall blocks for dispositions that have them (the corridor's wall band): static
     * bodies in `scene.walls`, so every team and summon collides with them, plus a visible
     * marker. The scene restart that ends the session removes them.
     */
    private buildObstacles(config: CrowdScenarioConfig) {
        this.obstacles = crowdObstacles(config.layout, this.arena())
        for (const obstacle of this.obstacles) {
            const x = obstacle.left + obstacle.width / 2
            const y = obstacle.top + obstacle.height / 2
            this.scene.walls.create(x, y).setDisplaySize(obstacle.width, obstacle.height).setVisible(false).refreshBody()
            this.scene.perRoundFx.add(this.scene.add.rectangle(x, y, obstacle.width, obstacle.height, 0x000000, 0.55).setStrokeStyle(2, 0xffffff, 0.6))
        }
    }

    startRound(config: CrowdScenarioConfig): void {
        this.scene.startRound()
        // the round start puts enemies back on their rows: move everyone to the disposition
        this.place()
        this.startTracking()
        if (!config.lockAbilities) return
        for (const { creature } of this.placements) {
            creature.mana = 0
            creature.manaLocked = true
        }
    }

    trajectory(): TrajectorySummary | null {
        return this.tracker?.summary() ?? null
    }

    /** Samples every crowd unit after each physics step while the fight lasts. */
    private startTracking() {
        this.stopTracking()
        this.tracker = new TrajectoryTracker<Creature>(this.scene.arenaBounds, this.obstacles)
        this.scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.sampleTrajectories, this)
    }

    private stopTracking() {
        this.scene.events?.off(Phaser.Scenes.Events.POST_UPDATE, this.sampleTrajectories, this)
    }

    private sampleTrajectories() {
        const tracker = this.tracker
        if (!tracker || this.scene.state !== "fighting") return
        for (const { creature, spawn } of this.placements) {
            if (!creature.active || !creature.scene) continue
            const velocity = creature.body?.velocity
            const target = creature.target
            tracker.sample(creature, spawn.team, creature.x, creature.y, velocity?.x ?? 0, velocity?.y ?? 0, creature.isInAttackRange(), target?.x, target?.y)
        }
    }

    private place() {
        for (const { creature, spawn } of this.placements) {
            if (!creature.active || !creature.scene) continue
            creature.boardX = spawn.x
            creature.boardY = spawn.y
            creature.teleportTo(spawn.x, spawn.y)
        }
    }

    aliveCounts(): CrowdAlive {
        return {
            player: this.scene.playerTeam.getChildren(true, true).length,
            enemy: this.scene.enemyTeam.getChildren(true, true).length,
        }
    }

    enableMonitor(): void {
        this.scene.performanceMonitor.enable()
    }

    resetFrameWindow(): void {
        this.scene.performanceMonitor.resetFrameWindow()
    }

    capture(): PerformanceSnapshot {
        return this.scene.performanceMonitor.capture()
    }

    movementTotals(): MovementCounterTotals {
        return readGameMovementTotals(this.scene, { strategy: "indexed", queries: 0, pairs: 0, rebuilds: 0, allocations: 0 })
    }

    reloadScene(): void {
        if(this.scene.arenaDebug?.active) this.scene.arenaDebug.changing=true
        this.scene.scene.restart()
    }

    schedule(delayMs: number, callback: () => void): () => void {
        const timer = this.scene.time.delayedCall(Math.max(0, delayMs), callback)
        return () => timer.remove(false)
    }

    environment(): SoakEnvironment {
        const renderer = this.scene.game.renderer
        return {
            arena:this.scene.arena && `${this.scene.arena.definition.name} ${this.scene.arena.grid.cols}x${this.scene.arena.grid.rows}`,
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
