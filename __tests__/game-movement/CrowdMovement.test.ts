import { describe, expect, it } from "vitest"
import { CROWD_LAYOUTS, CROWD_SIZES, crowdLayout, crowdTeamSizes } from "../../src/game/systems/Movement/CrowdLayouts"
import { CrowdSimulation, CrowdSimulationResult, DEFAULT_CROWD_ARENA, runCrowdSimulation, SimAgent } from "../../src/game/systems/Movement/CrowdSimulation"
import { PROXIMITY_CELL_SIZE } from "../../src/game/systems/Movement/CombatProximity"
import * as TargetDistance from "../../src/game/creature/TargetDistance"

/** Long enough for units spread over the whole arena to meet. */
const STEPS = 1200

const arenaCells = (Math.ceil(DEFAULT_CROWD_ARENA.width / PROXIMITY_CELL_SIZE) + 1) * (Math.ceil(DEFAULT_CROWD_ARENA.height / PROXIMITY_CELL_SIZE) + 1)

describe("crowd layouts", () => {
    it("are deterministic, inside the arena and split between both teams", () => {
        for (const layout of CROWD_LAYOUTS) {
            for (const units of CROWD_SIZES) {
                const spawns = crowdLayout(layout, units, DEFAULT_CROWD_ARENA)
                expect(crowdLayout(layout, units, DEFAULT_CROWD_ARENA)).toEqual(spawns)
                expect(spawns).toHaveLength(units)
                const sizes = crowdTeamSizes(units)
                expect(spawns.filter((spawn) => spawn.team === "player")).toHaveLength(sizes.player)
                for (const spawn of spawns) {
                    expect(spawn.x).toBeGreaterThanOrEqual(DEFAULT_CROWD_ARENA.left)
                    expect(spawn.x).toBeLessThanOrEqual(DEFAULT_CROWD_ARENA.left + DEFAULT_CROWD_ARENA.width)
                    expect(spawn.y).toBeGreaterThanOrEqual(DEFAULT_CROWD_ARENA.top)
                    expect(spawn.y).toBeLessThanOrEqual(DEFAULT_CROWD_ARENA.top + DEFAULT_CROWD_ARENA.height)
                }
            }
        }
    })
})

describe("crowd movement (headless)", () => {
    const results = new Map<string, { legacy: CrowdSimulationResult; indexed: CrowdSimulationResult }>()
    const run = (layout: (typeof CROWD_LAYOUTS)[number], units: number) => {
        const key = `${layout}-${units}`
        let pair = results.get(key)
        if (!pair) {
            pair = {
                legacy: runCrowdSimulation({ layout, units, strategy: "legacy", steps: STEPS }),
                indexed: runCrowdSimulation({ layout, units, strategy: "indexed", steps: STEPS }),
            }
            results.set(key, pair)
        }
        return pair
    }

    for (const layout of CROWD_LAYOUTS) {
        for (const units of CROWD_SIZES) {
            it(`${layout} × ${units}: reaches targets like before, never crosses a wall and does not jitter more than before`, () => {
                const { legacy, indexed } = run(layout, units)

                if (layout === "corridor") {
                    // without pathfinding some units are pushed against the wall band in both
                    // versions; the per-seed comparison is in the corridor test below
                    expect(indexed.obstacles).toBeGreaterThan(0)
                } else {
                    expect(indexed.reachedByTeam).toEqual(indexed.unitsByTeam)
                }
                expect(indexed.wallCrossings).toBe(0)
                expect(legacy.wallCrossings).toBe(0)
                expect(indexed.outsideArena).toBe(0)
                expect(indexed.nonFinite).toBe(0)
                expect(indexed.reversals).toBeLessThanOrEqual(legacy.reversals)
                // allocations only come from index buckets created the first time a cell is touched
                expect(indexed.allocations).toBeLessThanOrEqual(arenaCells)
                expect(indexed.allocations).toBeLessThan(legacy.allocations)
            })
        }
    }

    it("corridor with a real wall band: per team, over several dispositions, as many units arrive and get through the opening as before, and no more are retained", () => {
        type Counts = { player: number; enemy: number }
        const zero = (): Counts => ({ player: 0, enemy: 0 })
        const add = (into: Counts, from: Counts) => {
            into.player += from.player
            into.enemy += from.enemy
        }
        for (const units of CROWD_SIZES) {
            const totals = {
                legacy: { reached: zero(), passed: zero(), held: zero() },
                indexed: { reached: zero(), passed: zero(), held: zero() },
            }
            // a single disposition is chaotic (about one unit either way); twelve settle the comparison
            for (let seed = 1; seed <= 12; seed++) {
                for (const strategy of ["legacy", "indexed"] as const) {
                    const result = runCrowdSimulation({ layout: "corridor", units, strategy, steps: STEPS, seed })
                    expect(result.wallCrossings).toBe(0)
                    add(totals[strategy].reached, result.reachedByTeam)
                    add(totals[strategy].passed, result.passedByTeam)
                    add(totals[strategy].held, result.heldByTeam)
                }
            }
            // compared team by team: a loss on one side is not hidden by a gain on the other
            for (const team of ["player", "enemy"] as const) {
                expect(totals.indexed.reached[team]).toBeGreaterThanOrEqual(totals.legacy.reached[team])
                expect(totals.indexed.passed[team]).toBeGreaterThanOrEqual(totals.legacy.passed[team])
                expect(totals.indexed.held[team]).toBeLessThanOrEqual(totals.legacy.held[team])
                expect(totals.indexed.reached[team]).toBeGreaterThan(0)
            }
        }
    }, 60_000)

    it("judges arrival with range and line of sight taken from the same positions", () => {
        const { isWithinRange } = TargetDistance
        for (const strategy of ["legacy", "indexed"] as const) {
            const simulation = new CrowdSimulation({ layout: "corridor", units: 25, strategy, steps: 300 })
            const original = simulation.tracker.sample.bind(simulation.tracker)
            let samples = 0
            let rangeChanges = 0
            const lastInRange = new Map<SimAgent, boolean>()
            simulation.tracker.sample = (unit, team, x, y, vx, vy, inRange, targetX, targetY) => {
                samples += 1
                // the range passed is the one of the positions passed with it
                const expected = targetX !== undefined && targetY !== undefined && isWithinRange(x, y, targetX, targetY, unit.range)
                expect(inRange).toBe(expected)
                if (lastInRange.has(unit) && lastInRange.get(unit) !== inRange) rangeChanges += 1
                lastInRange.set(unit, inRange)
                original(unit, team, x, y, vx, vy, inRange, targetX, targetY)
            }
            simulation.run()
            expect(samples).toBeGreaterThan(0)
            expect(rangeChanges).toBeGreaterThan(0) // units walked into range during the run
        }
    })

    it("corridor: the one-unit difference of a single disposition comes from the decision cadence alone", () => {
        for (const units of CROWD_SIZES) {
            const legacy = runCrowdSimulation({ layout: "corridor", units, strategy: "legacy", steps: STEPS })
            // deciding every step (no cadence), the indexed avoidance takes the legacy path exactly
            const everyStep = runCrowdSimulation({ layout: "corridor", units, strategy: "indexed", steps: STEPS, decisionIntervalMs: 0 })
            expect(everyStep.reachedByTeam).toEqual(legacy.reachedByTeam)
            expect(everyStep.passedByTeam).toEqual(legacy.passedByTeam)
            expect(everyStep.heldByTeam).toEqual(legacy.heldByTeam)
            expect(everyStep.reversals).toBe(legacy.reversals)

            // with the cadence, one disposition may differ by about one unit per team
            const indexed = runCrowdSimulation({ layout: "corridor", units, strategy: "indexed", steps: STEPS })
            for (const team of ["player", "enemy"] as const) {
                expect(Math.abs(indexed.reachedByTeam[team] - legacy.reachedByTeam[team])).toBeLessThanOrEqual(1)
            }
        }
    }, 30_000)

    it("examines fewer pairs than the whole-field scan in dispersed groups, more so as the crowd grows", () => {
        const ratios = CROWD_SIZES.map((units) => {
            const { legacy, indexed } = run("dispersed", units)
            expect(indexed.pairsExamined).toBeLessThan(legacy.pairsExamined)
            return indexed.pairsExamined / legacy.pairsExamined
        })
        expect(ratios[ratios.length - 1]).toBeLessThan(ratios[0])
    })

    it("keeps neighbor queries exact while units are summoned, split, teleported and removed mid-fight", () => {
        const checks: string[] = []
        const verify = (simulation: CrowdSimulation, step: number) => {
            for (const agent of simulation.agents.filter((candidate) => candidate.active).slice(0, 8)) {
                const radius = 150
                const found = simulation.proximity
                    .queryCircle(agent.x, agent.y, radius, [])
                    .map((unit: SimAgent) => unit.id)
                    .sort()
                const expected = simulation.agents
                    .filter((unit) => unit.active && Math.hypot(unit.x - agent.x, unit.y - agent.y) <= radius)
                    .map((unit) => unit.id)
                    .sort()
                if (found.join() !== expected.join()) checks.push(`step ${step}: ${agent.id}`)
            }
        }

        let summoned: SimAgent | undefined
        const simulation = new CrowdSimulation({
            layout: "dense",
            units: 25,
            strategy: "indexed",
            steps: 300,
            beforeStep: (step, sim) => {
                if (step === 40) summoned = sim.addAgent("player", 300, 300)
                if (step === 60) sim.addAgent("enemy", sim.agents[3].x + 5, sim.agents[3].y) // split clone
                if (step === 80) sim.teleport(sim.agents[0], 800, 100)
                if (step === 100) sim.removeAgent(sim.agents[1])
                if (step === 120 && summoned) sim.removeAgent(summoned)
                if (step >= 40 && step % 10 === 0) verify(sim, step)
            },
        })
        const result = simulation.run()

        expect(checks).toEqual([])
        expect(result.nonFinite).toBe(0)
        expect(simulation.proximity.queryCircle(simulation.agents[1].x, simulation.agents[1].y, 1, []).includes(simulation.agents[1])).toBe(false)
    })
})
