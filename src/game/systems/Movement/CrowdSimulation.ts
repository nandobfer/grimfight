/**
 * Headless, deterministic crowd simulation for the movement benchmark (Phaser-free).
 *
 * It reproduces the per-frame movement of the combat loop without rendering: each
 * agent keeps or picks the closest enemy, stops inside its attack range, otherwise
 * walks toward it with the avoidance of the selected strategy; positions integrate
 * after every agent decided (as Arcade does), the disposition's wall blocks push bodies
 * out (they slide along them) and the arena walls clamp them.
 *
 * - `indexed`: CombatProximity + AvoidanceController, the same objects the game uses;
 * - `legacy`: LegacyAvoidance over the whole field, the pre-GRI-30 algorithm.
 *
 * Measured per run: unit pairs examined, objects created by the movement code, time
 * of the movement phase per step (average / P95), full avoidance decisions, and, sampled
 * every step by `TrajectoryTracker`: heading reversals ("tremor"), agents of each team
 * that reached attack range and wall crossings. Agents do not deal damage: the
 * population stays constant so runs are comparable.
 */

import { AvoidanceController, headingOf, obstacleRadius } from "../../creature/CreatureSteering"
import { LegacyAvoidanceCounters, legacyAvoidance } from "../../creature/LegacyAvoidance"
import { isWithinRange, pickTargetByDistance } from "../../creature/TargetDistance"
import { FrameSampleBuffer } from "../Performance/FrameSampleBuffer"
import { isInsideArena } from "./ArenaBounds"
import { CombatProximity, MovementStrategy } from "./CombatProximity"
import { arenaBoundsOf, CrowdArena, CrowdLayoutKind, crowdLayout, crowdObstacles, CrowdTeam } from "./CrowdLayouts"
import { CrowdObstacle, TrajectoryTracker } from "./TrajectoryTracker"

export interface CrowdSimulationOptions {
    layout: CrowdLayoutKind
    units: number
    strategy: MovementStrategy
    /** Simulated frames. */
    steps: number
    /** Simulated frame time (ms). */
    stepMs: number
    arena: CrowdArena
    /** Body side of every agent (px); the obstacle radius follows the game's rule. */
    bodySize: number
    speed: number
    /** Attack range of melee agents (px); every third agent is ranged. */
    meleeRange: number
    rangedRange: number
    /** Disposition seed; defaults to the fixed seed of the layout and size. */
    seed?: number
    /** Avoidance decision interval of the indexed strategy; defaults to the game's. Zero decides every step. */
    decisionIntervalMs?: number
    /** Called before each step (step index, simulation), e.g. to remove or teleport agents. */
    beforeStep?: (step: number, simulation: CrowdSimulation) => void
}

/** About one arena of the game: 15 × 8 board cells of 64 px. */
export const DEFAULT_CROWD_ARENA: CrowdArena = { left: 0, top: 0, width: 15 * 64, height: 8 * 64 }

export const defaultCrowdSimulationOptions: Omit<CrowdSimulationOptions, "layout" | "units" | "strategy"> = {
    steps: 600,
    stepMs: 1000 / 60,
    arena: DEFAULT_CROWD_ARENA,
    bodySize: 40,
    speed: 60,
    meleeRange: 64,
    rangedRange: 192,
}

export class SimAgent {
    readonly id: string
    readonly team: CrowdTeam
    x: number
    y: number
    vx = 0
    vy = 0
    readonly speed: number
    readonly range: number
    readonly body: { width: number; height: number }
    active = true
    canBeTargeted = true
    target?: SimAgent
    readonly avoidance: AvoidanceController
    readonly neighbors: SimAgent[] = []
    /** In attack range of its target on the current step. */
    inRange = false

    constructor(id: string, team: CrowdTeam, x: number, y: number, speed: number, range: number, bodySize: number, decisionIntervalMs?: number) {
        this.avoidance = new AvoidanceController(decisionIntervalMs)
        this.id = id
        this.team = team
        this.x = x
        this.y = y
        this.speed = speed
        this.range = range
        this.body = { width: bodySize, height: bodySize }
    }

    get avoidanceRadius(): number {
        return obstacleRadius(this.body)
    }
}

export interface CrowdSimulationResult {
    layout: CrowdLayoutKind
    units: number
    strategy: MovementStrategy
    steps: number
    stepMs: number
    /** Unit pairs examined by the movement code (whole run). */
    pairsExamined: number
    pairsPerStep: number
    /** Objects created by the movement code (legacy: vectors/arrays/closures; indexed: index buckets). */
    allocations: number
    /** Objects created after the first second of simulation (steady state). */
    steadyAllocations: number
    movementMs: { average: number; p95: number; max: number }
    decisions: number
    /** Heading changes above 90° between consecutive moving steps (sampled every step). */
    reversals: number
    /** Agents that were in attack range of their target at least once, with no wall block between them. */
    reachedRange: number
    reachedByTeam: { player: number; enemy: number }
    /** Agents that went from their side of the wall band to the other (corridor). */
    passedByTeam: { player: number; enemy: number }
    /** Agents that neither arrived nor passed the wall band (retained). */
    heldByTeam: { player: number; enemy: number }
    unitsByTeam: { player: number; enemy: number }
    /** Samples where an agent was outside the walls, inside a wall block or tunneled through one. */
    wallCrossings: number
    obstacles: number
    agents: number
    outsideArena: number
    nonFinite: number
}

const STEADY_STATE_STEPS = 60

export class CrowdSimulation {
    readonly options: CrowdSimulationOptions
    readonly agents: SimAgent[] = []
    readonly proximity: CombatProximity<SimAgent>
    readonly legacyCounters: LegacyAvoidanceCounters = { pairs: 0, allocations: 0 }
    /** Wall blocks of the disposition (the corridor's wall band). */
    readonly obstacles: CrowdObstacle[]
    readonly tracker: TrajectoryTracker<SimAgent>
    private frame = 0
    private now = 0
    private nextId = 0

    constructor(options: Pick<CrowdSimulationOptions, "layout" | "units" | "strategy"> & Partial<CrowdSimulationOptions>) {
        this.options = { ...defaultCrowdSimulationOptions, ...options }
        this.obstacles = crowdObstacles(this.options.layout, this.options.arena)
        this.tracker = new TrajectoryTracker<SimAgent>(arenaBoundsOf(this.options.arena), this.obstacles)
        this.proximity = new CombatProximity<SimAgent>({
            currentFrame: () => this.frame,
            forEachCombatant: (visit) => {
                for (let index = 0; index < this.agents.length; index++) visit(this.agents[index])
            },
        })

        for (const spawn of crowdLayout(this.options.layout, this.options.units, this.options.arena, this.options.seed)) {
            this.addAgent(spawn.team, spawn.x, spawn.y)
        }
    }

    get currentFrame(): number {
        return this.frame
    }

    addAgent(team: CrowdTeam, x: number, y: number): SimAgent {
        const index = this.nextId++
        const ranged = index % 3 === 2
        const agent = new SimAgent(`agent-${index}`, team, x, y, this.options.speed, ranged ? this.options.rangedRange : this.options.meleeRange, this.options.bodySize, this.options.decisionIntervalMs)
        this.agents.push(agent)
        this.proximity.invalidate()
        return agent
    }

    removeAgent(agent: SimAgent): void {
        agent.active = false
        agent.vx = 0
        agent.vy = 0
        this.proximity.invalidate()
    }

    teleport(agent: SimAgent, x: number, y: number): void {
        agent.x = x
        agent.y = y
        agent.avoidance.markMoved()
        this.tracker.relocate(agent, x, y)
        this.proximity.invalidate()
    }

    /** New phase (e.g. a round restart): drop indexed neighbors. */
    clearProximity(): void {
        this.proximity.clear()
    }

    private enemiesOf(team: CrowdTeam, out: SimAgent[]): SimAgent[] {
        out.length = 0
        for (const agent of this.agents) if (agent.team !== team) out.push(agent)
        return out
    }

    run(): CrowdSimulationResult {
        const { steps, stepMs, strategy } = this.options
        const timings = new FrameSampleBuffer(Math.max(1, steps))
        const playerEnemies: SimAgent[] = []
        const enemyEnemies: SimAgent[] = []
        let steadyStartAllocations = 0

        for (let step = 0; step < steps; step++) {
            this.options.beforeStep?.(step, this)
            this.frame += 1
            this.now += stepMs
            if (step === STEADY_STATE_STEPS) steadyStartAllocations = this.allocations()

            this.enemiesOf("player", playerEnemies)
            this.enemiesOf("enemy", enemyEnemies)

            const started = performance.now()
            for (const agent of this.agents) {
                if (!agent.active) continue
                this.think(agent, agent.team === "player" ? playerEnemies : enemyEnemies, strategy)
            }
            timings.push(performance.now() - started)

            this.integrate(stepMs)
            this.sampleTrajectories()
        }

        const stats = timings.stats()
        const pairs = this.pairs()
        const allocations = this.allocations()
        const trajectory = this.tracker.summary()
        return {
            layout: this.options.layout,
            units: this.options.units,
            strategy,
            steps,
            stepMs,
            pairsExamined: pairs,
            pairsPerStep: pairs / Math.max(1, steps),
            allocations,
            steadyAllocations: allocations - steadyStartAllocations,
            movementMs: { average: stats?.average ?? 0, p95: stats?.p95 ?? 0, max: stats?.max ?? 0 },
            decisions: this.agents.reduce((total, agent) => total + agent.avoidance.decisions, 0),
            reversals: trajectory.reversals,
            reachedRange: trajectory.reachedRange.player + trajectory.reachedRange.enemy,
            reachedByTeam: trajectory.reachedRange,
            passedByTeam: trajectory.passedOpening,
            heldByTeam: trajectory.held,
            unitsByTeam: trajectory.units,
            wallCrossings: trajectory.wallCrossings,
            obstacles: this.obstacles.length,
            agents: this.agents.length,
            outsideArena: this.agents.filter((agent) => !this.isInsideArena(agent)).length,
            nonFinite: this.agents.filter((agent) => !Number.isFinite(agent.x) || !Number.isFinite(agent.y)).length,
        }
    }

    pairs(): number {
        if (this.options.strategy === "legacy") return this.legacyCounters.pairs
        return this.proximity.stats.candidates + this.proximity.steeringCounter.pairs
    }

    allocations(): number {
        if (this.options.strategy === "legacy") return this.legacyCounters.allocations
        return this.proximity.stats.bucketsCreated
    }

    isInsideArena(agent: SimAgent): boolean {
        return isInsideArena(agent.x, agent.y, arenaBoundsOf(this.options.arena))
    }

    private think(agent: SimAgent, enemies: SimAgent[], strategy: MovementStrategy) {
        agent.inRange = false
        if (!agent.target?.active) agent.target = pickTargetByDistance(agent.x, agent.y, enemies, undefined, true)
        const target = agent.target
        if (!target) {
            agent.vx = 0
            agent.vy = 0
            return
        }

        if (isWithinRange(agent.x, agent.y, target.x, target.y, agent.range)) {
            agent.inRange = true
            agent.vx = 0
            agent.vy = 0
            return
        }

        // moveToTarget runs first, so the heading seen by avoidance points at the target
        const heading = headingOf(target.x - agent.x, target.y - agent.y)

        if (strategy === "legacy") {
            const result = legacyAvoidance(
                agent,
                { x: agent.x, y: agent.y, targetX: target.x, targetY: target.y, speed: agent.speed, velocityAngle: heading },
                this.agents,
                this.legacyCounters
            )
            agent.vx = result.vx
            agent.vy = result.vy
            return
        }

        const neighbors = this.proximity.queryAvoidanceNeighbors(agent.x, agent.y, agent.neighbors)
        const result = agent.avoidance.steer(
            agent,
            agent.x,
            agent.y,
            target,
            agent.speed,
            heading,
            neighbors,
            this.now,
            this.frame,
            agent.id,
            this.proximity.steeringCounter,
            // every simulated step moves the bodies (one physics step per step)
            this.now
        )
        neighbors.length = 0
        agent.vx = result.vx
        agent.vy = result.vy
    }

    /** Arcade-like integration; wall blocks push bodies out (they slide along them) and the walls clamp them. */
    private integrate(stepMs: number) {
        const { arena } = this.options
        const seconds = stepMs / 1000
        for (const agent of this.agents) {
            if (!agent.active) continue
            const half = agent.avoidanceRadius
            let x = agent.x + agent.vx * seconds
            let y = agent.y + agent.vy * seconds
            for (const obstacle of this.obstacles) {
                const pushed = pushOutOfObstacle(x, y, half, obstacle)
                x = pushed.x
                y = pushed.y
            }
            agent.x = Math.min(arena.left + arena.width - half, Math.max(arena.left + half, x))
            agent.y = Math.min(arena.top + arena.height - half, Math.max(arena.top + half, y))
        }
    }

    /**
     * After integration: range and line of sight are both judged on the positions physics just
     * produced (not on the range `think` saw before the step).
     */
    private sampleTrajectories() {
        for (const agent of this.agents) {
            if (!agent.active) continue
            const target = agent.target?.active ? agent.target : undefined
            const inRange = target !== undefined && isWithinRange(agent.x, agent.y, target.x, target.y, agent.range)
            this.tracker.sample(agent, agent.team, agent.x, agent.y, agent.vx, agent.vy, inRange, target?.x, target?.y)
        }
    }
}

/** Separates a circle from an axis-aligned block along the shortest way out. */
export function pushOutOfObstacle(x: number, y: number, radius: number, obstacle: CrowdObstacle): { x: number; y: number } {
    const right = obstacle.left + obstacle.width
    const bottom = obstacle.top + obstacle.height
    const closestX = Math.min(right, Math.max(obstacle.left, x))
    const closestY = Math.min(bottom, Math.max(obstacle.top, y))
    const dx = x - closestX
    const dy = y - closestY
    const distSq = dx * dx + dy * dy
    if (distSq >= radius * radius) return { x, y }

    if (distSq > 0) {
        const distance = Math.sqrt(distSq)
        return { x: closestX + (dx / distance) * radius, y: closestY + (dy / distance) * radius }
    }

    // center inside the block: leave through the nearest side
    const exits = [
        { gap: x - obstacle.left, x: obstacle.left - radius, y },
        { gap: right - x, x: right + radius, y },
        { gap: y - obstacle.top, x, y: obstacle.top - radius },
        { gap: bottom - y, x, y: bottom + radius },
    ]
    exits.sort((a, b) => a.gap - b.gap)
    return { x: exits[0].x, y: exits[0].y }
}

export function runCrowdSimulation(options: Pick<CrowdSimulationOptions, "layout" | "units" | "strategy"> & Partial<CrowdSimulationOptions>): CrowdSimulationResult {
    return new CrowdSimulation(options).run()
}
