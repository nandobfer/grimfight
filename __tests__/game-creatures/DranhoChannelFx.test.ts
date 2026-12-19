import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { GRAPHICS_PRESETS, GRAPHICS_PROFILES } from "../../src/game/systems/Graphics/GraphicsQuality"
import {
    ArcanePath,
    isDranhoDecorDue,
    planDranhoChannelFx,
    quadraticPoint,
    writeQuadraticPath,
} from "../../src/game/creature/classes/DranhoChannelFx"

it("alternates ally bends while keeping the original lift and beam wobble", () => {
    const path = new ArcanePath(),
        plan = planDranhoChannelFx(GRAPHICS_PROFILES.high)
    const from = { x: 0, y: 18 },
        to = { x: 100, y: 20 }
    for (const i of [0, 1]) {
        path.ally(from, to, plan, i)
        path.sample(0.5)
        expect(path.point).toEqual({ x: 50, y: i === 0 ? 3 : -15 })
    }
    path.beam(from, { x: 100, y: 18 }, plan, Math.floor(plan.beamStrands / 2), 0)
    path.sample(0.5)
    expect(path.point.y).toBeCloseTo((10 * Math.sin(2.31 * Math.floor(plan.beamStrands / 2)) - 27) / 2)
})

it.each([
    [0, 0],
    [0, 120],
    [120, 0],
    [-80, -40],
])("tracks moving endpoints and forward tangents at %s,%s", (x, y) => {
    const path = new ArcanePath(),
        buffer = path.points,
        origin = { x: 0, y: 0 },
        other = { x, y }
    const plan = planDranhoChannelFx(GRAPHICS_PROFILES.high)
    for (const ally of [true, false])
        for (let i = 0; i < plan.beamStrands; i++) {
            if (ally) path.ally(other, origin, plan, i)
            else path.beam(origin, other, plan, i, 300)
            expect(path.points).toBe(buffer)
            expect(buffer.slice(0, 2)).toEqual(ally ? [x, y - 18] : [0, -18])
            expect(buffer.slice(-2)).toEqual(ally ? [0, -20] : [x, y - 18])
            const angle = path.sample(0.5)
            expect(Number.isFinite(angle)).toBe(true)
            if (x || y) expect(angle).toBeCloseTo(ally ? Math.atan2(-2 - y, 0 - x) : Math.atan2(y, x))
            if (!ally) expect(path.point.y).toBeCloseTo(buffer[plan.pathSteps + 1])
        }
})

describe("Dranho channel FX plan (visual only)", () => {
    it("always keeps at least one beam strand and the core layer", () => {
        for (const preset of GRAPHICS_PRESETS) {
            const plan = planDranhoChannelFx(GRAPHICS_PROFILES[preset])
            expect(plan.beamStrands).toBeGreaterThanOrEqual(1)
            expect(plan.beamLayers).toBeGreaterThanOrEqual(1)
            expect(plan.beamLayers).toBeLessThanOrEqual(3)
            expect(plan.pathSteps).toBeGreaterThanOrEqual(2)
        }
    })

    it("clamps broken profile values to safe whole numbers", () => {
        const broken = structuredClone(GRAPHICS_PROFILES.high)
        broken.dranho = {
            beamStrands: 0,
            beamLayers: 9,
            pathSteps: Number.NaN,
            orbitMotes: -3,
            allyFlowSources: 2.7,
            allyFlowParticles: -1,
            decorIntervalMs: -5,
        }
        const plan = planDranhoChannelFx(broken)
        expect(plan.beamStrands).toBe(1)
        expect(plan.beamLayers).toBe(3)
        expect(plan.pathSteps).toBe(2)
        expect(plan.orbitMotes).toBe(0)
        expect(plan.allyFlowSources).toBe(2)
        expect(plan.allyFlowParticles).toBe(0)
        expect(plan.decorIntervalMs).toBe(0)
    })

    it("the path ends exactly on the target and starts on the caster", () => {
        const buffer: number[] = []
        for (const steps of [1, 6, 10]) {
            writeQuadraticPath(buffer, 10, 20, 55, -40, 123.4, 87.6, steps)
            expect(buffer).toHaveLength((steps + 1) * 2)
            expect([buffer[0], buffer[1]]).toEqual([10, 20])
            expect([buffer.at(-2), buffer.at(-1)]).toEqual([123.4, 87.6])
        }
    })

    it("reuses the same buffer instead of allocating a new path", () => {
        const buffer: number[] = []
        const first = writeQuadraticPath(buffer, 0, 0, 5, 5, 10, 0, 10)
        const second = writeQuadraticPath(buffer, 0, 0, 5, 5, 10, 0, 4)
        expect(second).toBe(first)
        expect(second).toHaveLength(10)
    })

    it("quadratic points stay on the curve ends", () => {
        const out = { x: 0, y: 0 }
        expect(quadraticPoint(1, 2, 3, 4, 5, 6, 0, out)).toEqual({ x: 1, y: 2 })
        expect(quadraticPoint(1, 2, 3, 4, 5, 6, 1, out)).toEqual({ x: 5, y: 6 })
    })

    it("the decorative layer is redrawn on its interval (every frame when the interval is zero)", () => {
        expect(isDranhoDecorDue(undefined, 100, 66)).toBe(true)
        expect(isDranhoDecorDue(100, 120, 66)).toBe(false)
        expect(isDranhoDecorDue(100, 166, 66)).toBe(true)
        expect(isDranhoDecorDue(100, 101, 0)).toBe(true)
        // a clock reset (new round) never freezes the decoration
        expect(isDranhoDecorDue(500, 10, 66)).toBe(true)
    })

    it("never reads the channel rules: cadence and damage live only in DranhoChannel.ts", () => {
        const fx = readFileSync(join(process.cwd(), "src/game/creature/classes/DranhoChannelFx.ts"), "utf8")
        const rules = readFileSync(join(process.cwd(), "src/game/creature/classes/DranhoChannel.ts"), "utf8")
        expect(fx).not.toMatch(/DRANHO_CHANNEL_(TICK_MS|SELF_AP_RATIO|TEAM_AP_RATIO)/)
        expect(rules).not.toMatch(/Graphics|graphicsProfile/)
    })
})
