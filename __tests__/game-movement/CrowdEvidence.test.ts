/**
 * Opt-in evidence for GRI-30: runs the headless crowd simulation for 10, 25 and 50 units
 * in every disposition with the legacy and the indexed avoidance (same disposition, same
 * duration, same seed) and writes docs/evidence/gri-30/headless.json.
 *
 *   GF_CROWD_EVIDENCE=1 pnpm exec vitest run __tests__/game-movement/CrowdEvidence.test.ts
 */
import { describe, expect, it } from "vitest"
import { mkdirSync, writeFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { cpus, platform, release } from "node:os"
import { CROWD_LAYOUTS, CROWD_SIZES } from "../../src/game/systems/Movement/CrowdLayouts"
import { CrowdSimulationResult, defaultCrowdSimulationOptions, runCrowdSimulation } from "../../src/game/systems/Movement/CrowdSimulation"
import { AVOIDANCE_DECISION_INTERVAL_MS } from "../../src/game/creature/CreatureSteering"
import { PROXIMITY_CELL_SIZE } from "../../src/game/systems/Movement/CombatProximity"
import { version } from "../../package.json"

const enabled = process.env.GF_CROWD_EVIDENCE === "1"
const OUTPUT = resolve(__dirname, "../../docs/evidence/gri-30/headless.json")
/** Simulated seconds per run. */
const STEPS = 1200

describe.runIf(enabled)("GRI-30 headless crowd evidence", () => {
    it(
        "compares legacy and indexed avoidance for 10, 25 and 50 units",
        () => {
            const runs: Array<{ legacy: CrowdSimulationResult; indexed: CrowdSimulationResult }> = []

            for (const layout of CROWD_LAYOUTS) {
                for (const units of CROWD_SIZES) {
                    // warm-up so JIT state does not favor the second strategy
                    runCrowdSimulation({ layout, units, strategy: "legacy", steps: 120 })
                    runCrowdSimulation({ layout, units, strategy: "indexed", steps: 120 })
                    const legacy = runCrowdSimulation({ layout, units, strategy: "legacy", steps: STEPS })
                    const indexed = runCrowdSimulation({ layout, units, strategy: "indexed", steps: STEPS })
                    runs.push({ legacy, indexed })
                }
            }

            const summary = runs.map(({ legacy, indexed }) => ({
                layout: legacy.layout,
                units: legacy.units,
                pairsPerStep: { legacy: round(legacy.pairsPerStep), indexed: round(indexed.pairsPerStep), ratio: round(indexed.pairsPerStep / legacy.pairsPerStep, 3) },
                allocations: { legacy: legacy.allocations, indexed: indexed.allocations, indexedSteadyState: indexed.steadyAllocations },
                movementMsP95: { legacy: round(legacy.movementMs.p95, 4), indexed: round(indexed.movementMs.p95, 4) },
                movementMsAverage: { legacy: round(legacy.movementMs.average, 4), indexed: round(indexed.movementMs.average, 4) },
                reachedRange: { legacy: `${legacy.reachedRange}/${legacy.agents}`, indexed: `${indexed.reachedRange}/${indexed.agents}` },
                reversals: { legacy: legacy.reversals, indexed: indexed.reversals },
                decisions: { indexed: indexed.decisions },
                outsideArena: { legacy: legacy.outsideArena, indexed: indexed.outsideArena },
            }))

            const evidence = {
                task: "GRI-30",
                appVersion: version,
                generatedAt: new Date().toISOString(),
                environment: { runtime: `node ${process.version}`, platform: `${platform()} ${release()}`, cpu: cpus()[0]?.model ?? "unknown" },
                scenario: {
                    steps: STEPS,
                    stepMs: defaultCrowdSimulationOptions.stepMs,
                    arena: defaultCrowdSimulationOptions.arena,
                    bodySize: defaultCrowdSimulationOptions.bodySize,
                    speed: defaultCrowdSimulationOptions.speed,
                    decisionIntervalMs: AVOIDANCE_DECISION_INTERVAL_MS,
                    notes: "agents deal no damage (constant population); movement time = avoidance + target choice of every agent per step",
                },
                summary,
                runs,
            }

            mkdirSync(dirname(OUTPUT), { recursive: true })
            writeFileSync(OUTPUT, JSON.stringify(evidence, null, 2) + "\n")
            console.table(summary.map((row) => ({ layout: row.layout, units: row.units, ...flatten(row) })))

            const { arena } = defaultCrowdSimulationOptions
            // the index only creates a bucket the first time a cell is touched
            const arenaCells = (Math.ceil(arena.width / PROXIMITY_CELL_SIZE) + 1) * (Math.ceil(arena.height / PROXIMITY_CELL_SIZE) + 1)
            for (const { legacy, indexed } of runs) {
                if (legacy.layout === "dispersed") expect(indexed.pairsExamined).toBeLessThan(legacy.pairsExamined)
                expect(indexed.allocations).toBeLessThanOrEqual(arenaCells)
                expect(indexed.allocations).toBeLessThan(legacy.allocations)
            }
        },
        600_000
    )
})

function round(value: number, digits = 1) {
    const factor = 10 ** digits
    return Math.round(value * factor) / factor
}

function flatten(row: Record<string, unknown>) {
    const out: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(row)) {
        if (key === "layout" || key === "units") continue
        if (value && typeof value === "object") for (const [inner, v] of Object.entries(value)) out[`${key}.${inner}`] = v
    }
    return out
}
