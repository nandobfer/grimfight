import { afterEach, describe, expect, it } from "vitest"
import { GAME_RECORDS_KEY, RunPersistence } from "../../src/game/systems/Run/RunPersistence"
import { setRunStorageWritesSuspended } from "../../src/game/tools/RunStorage"
import type { GameRecord } from "../../src/game/systems/GameRecord"

/** In-memory storage that records every write, in order. */
function recordingStorage(initial: Record<string, string> = {}) {
    const data = new Map(Object.entries(initial))
    const writes: Array<[string, string]> = []
    const storage = {
        getItem: (key: string) => data.get(key) ?? null,
        setItem: (key: string, value: string) => {
            writes.push([key, value])
            data.set(key, value)
        },
        removeItem: (key: string) => void data.delete(key),
    }
    return { data, writes, storage, persistence: new RunPersistence(() => storage) }
}

afterEach(() => setRunStorageWritesSuspended(false))

describe("RunPersistence", () => {
    it("writes a request at once outside a batch", () => {
        const { writes, persistence } = recordingStorage()

        persistence.request("progress", () => "1")

        expect(writes).toEqual([["progress", "1"]])
    })

    it("writes each key once at the end of a batch, with the state of that moment", () => {
        const { writes, persistence } = recordingStorage()
        let gold = 0

        persistence.batch(() => {
            for (let step = 0; step < 5; step++) {
                gold += 1
                persistence.request("progress", () => JSON.stringify({ gold }))
            }
            persistence.request("store", () => "[]")
            expect(writes).toEqual([])
            gold += 1
        })

        expect(writes.filter(([key]) => key === "progress")).toEqual([["progress", JSON.stringify({ gold })]])
        expect(writes.filter(([key]) => key === "store")).toHaveLength(1)
    })

    it("writes the board before the progress, whose run record reads it", () => {
        const { writes, persistence } = recordingStorage()

        persistence.batch(() => {
            persistence.request("progress", () => "p")
            persistence.request("characters", () => "c")
        })

        expect(writes.map(([key]) => key)).toEqual(["characters", "progress"])
    })

    it("only the outermost batch writes", () => {
        const { writes, persistence } = recordingStorage()

        persistence.batch(() => {
            persistence.batch(() => persistence.request("progress", () => "inner"))
            expect(writes).toEqual([])
            persistence.request("progress", () => "outer")
        })

        expect(writes).toEqual([["progress", "outer"]])
        expect(persistence.isBatching).toBe(false)
    })

    it("writes nothing when the batch throws, keeping the last complete save", () => {
        const { data, writes, persistence } = recordingStorage({ progress: "before" })

        expect(() =>
            persistence.batch(() => {
                persistence.request("progress", () => "half")
                persistence.request("store", () => "half")
                throw new Error("floor build failed")
            })
        ).toThrow("floor build failed")

        expect(writes).toEqual([])
        expect(data.get("progress")).toBe("before")
        // the next transition starts clean
        persistence.request("progress", () => "after")
        expect(writes).toEqual([["progress", "after"]])
    })

    it("ignores ordinary requests while hydrating and writes each repair once at the end", () => {
        const { writes, persistence } = recordingStorage()

        persistence.hydrate(() => {
            expect(persistence.isHydrating).toBe(true)
            persistence.request("progress", () => "partial")
            persistence.request("characters", () => "partial")
            persistence.repair("bench", () => "repaired-1")
            persistence.repair("bench", () => "repaired-2")
            expect(writes).toEqual([])
        })

        expect(persistence.isHydrating).toBe(false)
        expect(writes).toEqual([["bench", "repaired-2"]])
    })

    it("restores the hydration flag even when loading throws", () => {
        const { writes, persistence } = recordingStorage()

        expect(() =>
            persistence.hydrate(() => {
                persistence.repair("bench", () => "x")
                throw new Error("broken save")
            })
        ).toThrow()

        expect(persistence.isHydrating).toBe(false)
        expect(writes).toEqual([])
    })

    it("keeps the other tab's save while a debug session suspends run writes", () => {
        const { data, writes, persistence } = recordingStorage({ progress: "real" })
        setRunStorageWritesSuspended(true)

        persistence.batch(() => persistence.request("progress", () => "throwaway"))
        // another tab of the same origin saves meanwhile
        data.set("progress", "other tab")
        persistence.request("progress", () => "throwaway again")
        setRunStorageWritesSuspended(false)

        expect(writes).toEqual([])
        expect(data.get("progress")).toBe("other tab")
    })

    it("tells a missing key apart from an unreadable one", () => {
        const { persistence } = recordingStorage({ progress: "{not json", store: "[]" })

        expect(persistence.read("progress")).toEqual({ status: "corrupt", value: undefined })
        expect(persistence.read("bench")).toEqual({ status: "absent", value: undefined })
        expect(persistence.read("store")).toEqual({ status: "ok", value: [] })
    })

    it("appends run records without touching the run keys or losing earlier records", () => {
        const earlier = { floor: 3, finishedAt: 1, comp: [], augments: [] } as GameRecord
        const { data, writes, persistence } = recordingStorage({ [GAME_RECORDS_KEY]: JSON.stringify([earlier]) })

        persistence.batch(() => {
            persistence.request("progress", () => "p")
            persistence.appendRecord({ floor: 9, finishedAt: 2, comp: [], augments: [] } as GameRecord)
        })

        expect(persistence.readRecords().map((record) => record.floor)).toEqual([3, 9])
        expect(writes.filter(([key]) => key === GAME_RECORDS_KEY)).toHaveLength(1)
        expect(data.get("progress")).toBe("p")
    })
})
