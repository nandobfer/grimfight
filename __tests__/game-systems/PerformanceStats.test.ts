import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { FrameSampleBuffer, fpsFromFrameTime, nearestRank } from "../../src/game/systems/Performance/FrameSampleBuffer"
import {
    countClockTimers,
    countEmitterListeners,
    estimateTextureBytes,
    metricNumber,
    readHeap,
} from "../../src/game/systems/Performance/PerformanceMetrics"
import { analyzeMetricTrend, analyzeResourceTrends, defaultResourceTrendOptions, NOISY_TREND_METRICS } from "../../src/game/systems/Performance/ResourceTrend"
import {
    areRunStorageWritesSuspended,
    removeRunStorage,
    RUN_JOURNAL_KEY,
    RUN_STORAGE_KEYS,
    setRunStorageWritesSuspended,
    writeRunStorage,
} from "../../src/game/tools/RunStorage"

describe("FrameSampleBuffer", () => {
    it("keeps a fixed capacity and drops the oldest samples", () => {
        const buffer = new FrameSampleBuffer(4)
        for (let value = 1; value <= 10; value++) buffer.push(value)

        expect(buffer.length).toBe(buffer.capacity)
        expect(buffer.values()).toEqual([7, 8, 9, 10])
    })

    it("reports ordered percentiles bounded by the max", () => {
        const buffer = new FrameSampleBuffer(200)
        for (let index = 0; index < 200; index++) buffer.push((index * 37) % 50)

        const stats = buffer.stats()!
        expect(stats.p95).toBeLessThanOrEqual(stats.p99)
        expect(stats.p99).toBeLessThanOrEqual(stats.max)
        expect(stats.average).toBeLessThanOrEqual(stats.max)
        expect(stats.count).toBe(200)
    })

    it("has no statistics while empty and after clear", () => {
        const buffer = new FrameSampleBuffer(8)
        expect(buffer.stats()).toBeNull()

        buffer.push(16)
        buffer.clear()
        expect(buffer.stats()).toBeNull()
    })

    it("ignores non-finite and negative samples", () => {
        const buffer = new FrameSampleBuffer(8)
        buffer.push(Number.NaN)
        buffer.push(Number.POSITIVE_INFINITY)
        buffer.push(-1)
        buffer.push(10)

        expect(buffer.values()).toEqual([10])
    })

    it("uses the nearest-rank percentile and derives fps from the average", () => {
        const sorted = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
        expect(nearestRank(sorted, 0.95)).toBe(10)
        expect(nearestRank(sorted, 0.5)).toBe(5)
        expect(fpsFromFrameTime(20)).toBeCloseTo(1000 / 20)
        expect(fpsFromFrameTime(0)).toBeNull()
    })
})

describe("PerformanceMetrics", () => {
    it("reports the heap unavailable when performance.memory is missing", () => {
        const heap = readHeap({})
        expect(heap.used.status).toBe("unavailable")
        expect(heap.total.status).toBe("unavailable")
        expect(metricNumber(heap.used)).toBeNull()
        expect(readHeap(undefined).used.status).toBe("unavailable")
    })

    it("reports the heap as measured when the browser exposes it", () => {
        const heap = readHeap({ memory: { usedJSHeapSize: 100, totalJSHeapSize: 200, jsHeapSizeLimit: 400 } })
        expect(heap.used).toMatchObject({ status: "measured", value: 100 })
        expect(heap.total).toMatchObject({ status: "measured", value: 200 })
        expect(heap.limit).toMatchObject({ status: "measured", value: 400 })
    })

    it("always labels texture memory as an estimate proportional to the dimensions", () => {
        const one = estimateTextureBytes([{ width: 64, height: 32 }])
        const doubled = estimateTextureBytes([{ width: 128, height: 32 }])
        const twoSources = estimateTextureBytes([
            { width: 64, height: 32 },
            { width: 64, height: 32 },
        ])

        expect(one.status).toBe("estimated")
        expect(metricNumber(doubled)).toBe(metricNumber(one)! * 2)
        expect(metricNumber(twoSources)).toBe(metricNumber(one)! * 2)
    })

    it("skips texture sources without valid dimensions", () => {
        const empty = estimateTextureBytes([{ width: 0, height: 10 }, { width: Number.NaN, height: 10 }])
        expect(empty).toMatchObject({ status: "estimated", value: 0 })
    })

    it("counts clock timers only when the clock has the expected shape", () => {
        expect(countClockTimers({ _active: [1, 2], _pendingInsertion: [3] })).toMatchObject({ status: "measured", value: 3 })
        expect(countClockTimers({}).status).toBe("unavailable")
        expect(countClockTimers({ _active: 2, _pendingInsertion: [] }).status).toBe("unavailable")
        expect(countClockTimers(undefined).status).toBe("unavailable")
    })

    it("sums listeners across every event of an emitter", () => {
        const counts: Record<string, number> = { a: 2, b: 3 }
        const emitter = { eventNames: () => Object.keys(counts), listenerCount: (event: string | symbol) => counts[String(event)] ?? 0 }
        expect(countEmitterListeners(emitter)).toBe(5)
    })
})

describe("ResourceTrend", () => {
    const windowSize = defaultResourceTrendOptions.windowSize
    const series = (values: number[]) => values.map((value) => ({ metric: value }))

    it("flags a steadily growing series", () => {
        const values = Array.from({ length: windowSize * 4 }, (_, index) => index)
        const result = analyzeMetricTrend("metric", series(values))

        expect(result.evaluated).toBe(true)
        expect(result.persistentGrowth).toBe(true)
    })

    it("does not flag a stable or oscillating series", () => {
        const stable = Array.from({ length: windowSize * 4 }, () => 10)
        const oscillating = Array.from({ length: windowSize * 4 }, (_, index) => (index % 2 === 0 ? 10 : 20))

        expect(analyzeMetricTrend("metric", series(stable)).persistentGrowth).toBe(false)
        expect(analyzeMetricTrend("metric", series(oscillating)).persistentGrowth).toBe(false)
    })

    it("does not judge a series shorter than two windows", () => {
        const values = Array.from({ length: windowSize * 2 - 1 }, (_, index) => index)
        const result = analyzeMetricTrend("metric", series(values))

        expect(result.evaluated).toBe(false)
        expect(result.persistentGrowth).toBe(false)
    })

    it("derives the windows from the provided options", () => {
        const values = [1, 1, 5, 5]
        expect(analyzeMetricTrend("metric", series(values), { windowSize: 2 }).persistentGrowth).toBe(true)
        expect(analyzeMetricTrend("metric", series(values), { windowSize: 3 }).evaluated).toBe(false)
    })

    it("ignores unavailable points and marks noisy heap metrics", () => {
        const points = [{ heapUsedBytes: null }, { heapUsedBytes: 1 }]
        const [result] = analyzeResourceTrends(points)
        const noisyMetric = Array.from(NOISY_TREND_METRICS)[0]

        expect(result.samples).toBe(1)
        expect(analyzeMetricTrend(noisyMetric, points).note).toBeDefined()
        expect(analyzeMetricTrend("displayObjects", points).note).toBeUndefined()
    })
})

describe("RunStorage", () => {
    const makeStorage = (initial: Record<string, string>) => {
        const data = new Map(Object.entries(initial))
        return {
            data,
            getItem: (key: string) => data.get(key) ?? null,
            setItem: (key: string, value: string) => void data.set(key, value),
            removeItem: (key: string) => void data.delete(key),
        }
    }

    it("keeps progress another tab writes while this page's writes are suspended", () => {
        const [progress, characters] = RUN_STORAGE_KEYS
        const storage = makeStorage({ [progress]: "before the soak" })

        setRunStorageWritesSuspended(true)
        try {
            writeRunStorage(progress, "soak state", storage)
            // Another tab of the same origin keeps playing and saves.
            storage.setItem(progress, "other tab, next floor")
            storage.setItem(characters, "other tab, new run")
            writeRunStorage(characters, "soak state", storage)
        } finally {
            // The soak ends: nothing is written back.
            setRunStorageWritesSuspended(false)
        }

        expect(storage.getItem(progress)).toBe("other tab, next floor")
        expect(storage.getItem(characters)).toBe("other tab, new run")
    })

    it("keeps the real save untouched while writes are suspended, even without any cleanup", () => {
        const [progress] = RUN_STORAGE_KEYS
        const storage = makeStorage({ [progress]: "original" })

        setRunStorageWritesSuspended(true)
        try {
            expect(writeRunStorage(progress, "soak state", storage)).toBe(false)
            for (const key of RUN_STORAGE_KEYS) writeRunStorage(key, "soak state", storage)
        } finally {
            // Simulates the page dying: nothing restores the backup; the next session reads storage as is.
            setRunStorageWritesSuspended(false)
        }

        expect(storage.getItem(progress)).toBe("original")
        expect(storage.data.size).toBe(1)
        expect(writeRunStorage(progress, "normal play", storage)).toBe(true)
        expect(storage.getItem(progress)).toBe("normal play")
        expect(areRunStorageWritesSuspended()).toBe(false)
    })

    it("routes every run write through the suspendable writer", () => {
        const sources = ["src/game/scenes/Game.ts", "src/game/creature/character/CharacterStore.ts", "src/game/creature/character/Bench.ts"].map((path) =>
            readFileSync(join(process.cwd(), path), "utf8")
        )
        for (const source of sources) {
            for (const key of RUN_STORAGE_KEYS) {
                expect(source).not.toContain(`localStorage.setItem("${key}"`)
            }
        }
        // Every run key goes through the single run writer, which writes through the suspendable writer.
        const persistence = readFileSync(join(process.cwd(), "src/game/systems/Run/RunPersistence.ts"), "utf8")
        expect(persistence).toContain("writeRunStorage(key, value, storage)")
        expect(persistence).toContain("writeRunStorage(RUN_JOURNAL_KEY, JSON.stringify(journal), storage)")
        expect(persistence).toContain("writeRunStorage(key, journal[key], storage)")
        expect(persistence).not.toContain("setItem(")
        // removals: the journal of a commit already copied to its keys, and the run keys on New Game
        expect(persistence.match(/removeRunStorage\(/g)).toHaveLength(2)
        expect(persistence).toContain("removeRunStorage(RUN_JOURNAL_KEY, storage)")
        expect(persistence).toContain("for (const key of RUN_STORAGE_KEYS) {\n            if (keepJournal && key === RUN_JOURNAL_KEY) continue\n            removeRunStorage(key, storage)")
        expect(sources.join("\n")).toMatch(/runPersistence\.request\("progress"/)
        expect(sources.join("\n")).toMatch(/runPersistence\.request\("characters"/)
        expect(sources.join("\n")).toMatch(/requestRunWrite\(this\.scene, "store"/)
        expect(sources.join("\n")).toMatch(/requestRunWrite\(this\.scene, "bench"/)
    })

    it("has no code path that writes a snapshot of the run keys back", () => {
        const sources = ["src/game/tools/RunStorage.ts", "src/game/systems/Performance/SoakRunner.ts", "src/game/systems/Performance/GameSoakPort.ts"].map((path) =>
            readFileSync(join(process.cwd(), path), "utf8")
        )
        for (const source of sources) {
            expect(source).not.toMatch(/restoreRunStorage|backupRunStorage|restoreStorage|localStorage\.setItem/)
        }
        // RunStorage removes a key only through the suspendable remover (the commit journal)
        const [runStorage, soakRunner, soakPort] = sources
        expect(runStorage.match(/removeItem\(/g)).toHaveLength(1)
        expect(runStorage).toContain("if (runWritesSuspended) return false\n    storage.removeItem(key)")
        expect(soakRunner).not.toContain("removeItem(")
        expect(soakPort).not.toContain("removeItem(")
    })

    it("never removes a run key while writes are suspended", () => {
        const storage = makeStorage({ [RUN_JOURNAL_KEY]: "pending commit of another tab" })

        setRunStorageWritesSuspended(true)
        try {
            expect(removeRunStorage(RUN_JOURNAL_KEY, storage)).toBe(false)
        } finally {
            setRunStorageWritesSuspended(false)
        }

        expect(storage.getItem(RUN_JOURNAL_KEY)).toBe("pending commit of another tab")
    })
})
