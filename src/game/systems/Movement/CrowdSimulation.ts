/**
 * Headless, deterministic crowd simulation for the movement benchmark (Phaser-free).
 *
 * It reproduces the per-frame movement of the combat loop without rendering: each
 * agent keeps or picks the closest enemy, stops inside its attack range, otherwise
 * walks toward it with the avoidance of the selected strategy; positions integrate
 * after every agent decided (as Arcade does) and the arena walls clamp them.
 *
 * - `indexed`: CombatProximity + AvoidanceController, the same objects the game uses;
 * - `legacy`: LegacyAvoidance over the whole field, the pre-GRI-30 algorithm.
 *
 * Measured per run: unit pairs examined, objects created by the movement code, time
 * of the movement phase per step (average / P95), full avoidance decisions, heading
 * reversals ("tremor"), agents that reached attack range and agents outside the arena.
 * Agents do not deal damage: the population stays constant so runs are comparable.
 */

import { AvoidanceController, headingOf, obstacleRadius } from "../../creature/CreatureSteering"
import { LegacyAvoidanceCounters, legacyAvoidance } from "../../creature/LegacyAvoidance"
import { isWithinRange, pickTargetByDistance } from "../../creature/TargetDistance"
import { FrameSampleBuffer } from "../Performance/FrameSampleBuffer"
import { CombatProximity, MovementStrategy } from "./CombatProximity"
import { CrowdArena, CrowdLayoutKind, crowdLayout, CrowdTeam } from "./CrowdLayouts"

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
    readonly avoidance = new AvoidanceController()
    readonly neighbors: SimAgent[] = []
    reachedRange = false
    reversals = 0
    lastHeading: number | undefined
    movedLastStep = false

    constructor(id: string, team: CrowdTeam, x: number, y: number, speed: number, range: number, bodySize: number) {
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
    reversals: number
    reachedRange: number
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
    private frame = 0
    private now = 0
    private nextId = 0

    constructor(options: Pick<CrowdSimulationOptions, "layout" | "units" | "strategy"> & Partial<CrowdSimulationOptions>) {
        this.options = { ...defaultCrowdSimulationOptions, ...options }
        this.proximity = new CombatProximity<SimAgent>({
            currentFrame: () => this.frame,
            forEachCombatant: (visit) => {
                for (let index = 0; index < this.agents.length; index++) visit(this.agents[index])
            },
        })

        for (const spawn of crowdLayout(this.options.layout, this.options.units, this.options.arena)) {
            this.addAgent(spawn.team, spawn.x, spawn.y)
        }
    }

    get currentFrame(): number {
        return this.frame
    }

    addAgent(team: CrowdTeam, x: number, y: number): SimAgent {
        const index = this.nextId++
        const ranged = index % 3 === 2
        const agent = new SimAgent(`agent-${index}`, team, x, y, this.options.speed, ranged ? this.options.rangedRange : this.options.meleeRange, this.options.bodySize)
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
        }

        const stats = timings.stats()
        const pairs = this.pairs()
        const allocations = this.allocations()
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
            reversals: this.agents.reduce((total, agent) => total + agent.reversals, 0),
            reachedRange: this.agents.filter((agent) => agent.reachedRange).length,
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
        const { arena } = this.options
        return agent.x >= arena.left && agent.x <= arena.left + arena.width && agent.y >= arena.top && agent.y <= arena.top + arena.height
    }

    private think(agent: SimAgent, enemies: SimAgent[], strategy: MovementStrategy) {
        if (!agent.target?.active) agent.target = pickTargetByDistance(agent.x, agent.y, enemies, undefined, true)
        const target = agent.target
        if (!target) {
            agent.vx = 0
            agent.vy = 0
            agent.movedLastStep = false
            return
        }

        if (isWithinRange(agent.x, agent.y, target.x, target.y, agent.range)) {
            agent.reachedRange = true
            agent.vx = 0
            agent.vy = 0
            agent.movedLastStep = false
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
            this.setVelocity(agent, result.vx, result.vy)
            return
        }

        const neighbors = this.proximity.queryAvoidanceNeighbors(agent.x, agent.y, agent.neighbors)
        const result = agent.avoidance.steer(agent, agent.x, agent.y, target, agent.speed, heading, neighbors, this.now, this.frame, agent.id, this.proximity.steeringCounter)
        neighbors.length = 0
        this.setVelocity(agent, result.vx, result.vy)
    }

    private setVelocity(agent: SimAgent, vx: number, vy: number) {
        const heading = Math.atan2(vy, vx)
        if (agent.movedLastStep && agent.lastHeading !== undefined) {
            let turn = Math.abs(heading - agent.lastHeading)
            if (turn > Math.PI) turn = Math.PI * 2 - turn
            if (turn > Math.PI / 2) agent.reversals += 1
        }
        agent.lastHeading = heading
        agent.movedLastStep = true
        agent.vx = vx
        agent.vy = vy
    }

    /** Arcade-like integration; the walls keep bodies inside the arena. */
    private integrate(stepMs: number) {
        const { arena } = this.options
        const seconds = stepMs / 1000
        for (const agent of this.agents) {
            if (!agent.active) continue
            const half = agent.avoidanceRadius
            agent.x = Math.min(arena.left + arena.width - half, Math.max(arena.left + half, agent.x + agent.vx * seconds))
            agent.y = Math.min(arena.top + arena.height - half, Math.max(arena.top + half, agent.y + agent.vy * seconds))
        }
    }
}

export function runCrowdSimulation(options: Pick<CrowdSimulationOptions, "layout" | "units" | "strategy"> & Partial<CrowdSimulationOptions>): CrowdSimulationResult {
    return new CrowdSimulation(options).run()
}
