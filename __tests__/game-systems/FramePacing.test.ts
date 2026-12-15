import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import {
    COMMON_REFRESH_RATES,
    DEFAULT_PHYSICS_HZ,
    DROPPED_FRAME_BUDGET_RATIO,
    droppedFrameThresholdMs,
    frameBudgetMs,
    gameFpsConfig,
    gameFramePacing,
} from "../../src/game/systems/Performance/FramePacing"

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8")

describe("frame pacing policy", () => {
    it("never limits the frame rate", () => {
        const config = gameFpsConfig()
        // Phaser's `limit` drops callbacks below the limit interval; 0 means requestAnimationFrame cadence.
        expect(config.limit).toBe(0)
        expect(config.forceSetTimeOut).toBe(false)
        expect(config.smoothStep).toBe(true)
    })

    it("hands out copies so no game config can mutate the shared policy", () => {
        const config = gameFpsConfig()
        config.limit = 30
        expect(gameFramePacing.limit).toBe(0)
        expect(gameFpsConfig().limit).toBe(0)
        expect(Object.isFrozen(gameFramePacing)).toBe(true)
    })

    it("derives the budget and the drop threshold from the refresh rate", () => {
        for (const hz of COMMON_REFRESH_RATES) {
            expect(frameBudgetMs(hz) * hz).toBeCloseTo(1000)
            expect(droppedFrameThresholdMs(hz)).toBeCloseTo(frameBudgetMs(hz) * DROPPED_FRAME_BUDGET_RATIO)
            expect(droppedFrameThresholdMs(hz)).toBeGreaterThan(frameBudgetMs(hz))
        }
    })

    it("is the only fps configuration of the game and of the asset preview", () => {
        for (const file of ["src/game/main.ts", "src/preview/PreviewPhaserCanvas.tsx"]) {
            const source = read(file)
            expect(source).toContain("fps: gameFpsConfig()")
            expect(source).not.toMatch(/fps:\s*\{/)
            expect(source).not.toMatch(/\blimit\s*:/)
            expect(source).not.toContain("forceSetTimeOut")
        }
    })

    it("starts Arcade at the default step and leaves the rest to the physics rate controller", () => {
        const main = read("src/game/main.ts")
        expect(main).toContain("arcade: { fps: DEFAULT_PHYSICS_HZ }")
        expect(DEFAULT_PHYSICS_HZ).toBeGreaterThan(0)
    })
})
