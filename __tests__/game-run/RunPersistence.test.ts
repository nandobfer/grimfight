import { afterEach, describe, expect, it } from "vitest"
import { GAME_RECORDS_KEY, RUN_JOURNAL_KEY, RunPersistence } from "../../src/game/systems/Run/RunPersistence"

const quota = (): never => {
    throw new DOMException("The quota has been exceeded.", "QuotaExceededError")
}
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
    it('replaces all four run keys while a record is still waiting for recovery', () => {
        const history = JSON.stringify([{ floor: 18, finishedAt: 1, comp: [], augments: [] }])
        const { data, storage } = recordingStorage({
            progress: 'previous', characters: 'previous', bench: 'previous', store: 'previous',
            [RUN_JOURNAL_KEY]: JSON.stringify({ gamerecords: history, progress: 'pending' }),
        })
        const blocked = new RunPersistence(() => ({ ...storage,
            setItem: (key, value) => key === GAME_RECORDS_KEY ? quota() : storage.setItem(key, value),
        }))
        blocked.recover()
        const next = { progress: '{"configuration":{"arenaSizeId":"expanded"}}', characters: '[1]', store: '[2]', bench: '[]' }
        blocked.batch(() => {
            for (const key of ['characters', 'progress', 'store', 'bench'] as const) blocked.request(key, () => next[key])
        })
        new RunPersistence(() => storage).recover()
        expect(Object.fromEntries(data)).toEqual({ ...next, gamerecords: history })
    })

    it("does not expose any key from an incomplete new arena", () => {
        const old = {progress:'{"floor":8}',characters:'[1]',bench:'[2]',store:'[3]',gamerecords:'[4]'}
        const {data,persistence} = recordingStorage(old)
        expect(() => persistence.batch(() => {
            persistence.request('bench', () => '[]')
            persistence.request('store', () => '[5]')
            persistence.request('characters', () => '[6]')
            persistence.request('progress', () => '{"configuration":{"arenaSizeId":"expanded"}}')
            throw Error('floor unavailable')
        })).toThrow('floor unavailable')
        expect(Object.fromEntries(data)).toEqual(old)
    })
    it("confirms the arena checkpoint only when the entire save reaches storage", () => {
        const { data, storage, persistence } = recordingStorage({ progress: "1" })
        const write = storage.setItem
        const checkpoint = () => persistence.persist(() => {
            persistence.request("progress", () => "2")
            persistence.request("characters", () => "[]")
        })

        storage.setItem = quota
        expect(checkpoint()).toBe(false)
        expect(data.get("progress")).toBe("1")
        storage.setItem = write
        setRunStorageWritesSuspended(true)
        expect(checkpoint()).toBe(false)
        setRunStorageWritesSuspended(false)
        expect(checkpoint()).toBe(true)
        expect(data.get("progress")).toBe("2")
        expect(data.get("characters")).toBe("[]")
    })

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

        // the commit is journaled first, then copied key by key, then the journal is dropped
        expect(writes.map(([key]) => key)).toEqual([RUN_JOURNAL_KEY, "characters", "progress"])
    })

    it("a commit is atomic: a failed key write leaves the complete new state readable, then recovers it", () => {
        const { data, writes, storage } = recordingStorage({ characters: "old board", progress: "old progress" })
        let full = true
        const failing = { ...storage, setItem: (key: string, value: string) => (full && key === "progress" ? quota() : storage.setItem(key, value)) }
        const persistence = new RunPersistence(() => failing)

        persistence.batch(() => {
            persistence.request("characters", () => JSON.stringify("new board"))
            persistence.request("progress", () => JSON.stringify("new progress"))
        })

        // the board was copied, the progress was not: the keys alone would mix both states
        expect(data.get("characters")).toBe(JSON.stringify("new board"))
        expect(data.get("progress")).toBe("old progress")
        // a reload (a new writer on the same storage) still reads only the new state
        const reloaded = new RunPersistence(() => failing)
        expect(reloaded.read("progress").value).toBe("new progress")
        expect(reloaded.read("characters").value).toBe("new board")

        full = false
        reloaded.recover()
        expect(data.get("progress")).toBe(JSON.stringify("new progress"))
        expect(data.has(RUN_JOURNAL_KEY)).toBe(false)
        expect(writes.at(-1)).toEqual(["progress", JSON.stringify("new progress")])
    })

    it("a commit that can't be journaled changes no key", () => {
        const { data, storage } = recordingStorage({ characters: "old board", progress: "old progress" })
        const failing = { ...storage, setItem: (key: string, value: string) => (key === RUN_JOURNAL_KEY ? quota() : storage.setItem(key, value)) }
        const persistence = new RunPersistence(() => failing)

        persistence.batch(() => {
            persistence.request("characters", () => "new board")
            persistence.request("progress", () => "new progress")
        })

        expect(Object.fromEntries(data)).toEqual({ characters: "old board", progress: "old progress" })
    })

    it("a later commit keeps the keys a pending commit did not copy yet", () => {
        const { data, storage } = recordingStorage({ progress: "old progress" })
        let full = true
        const failing = { ...storage, setItem: (key: string, value: string) => (full && key === "progress" ? quota() : storage.setItem(key, value)) }
        const persistence = new RunPersistence(() => failing)
        persistence.batch(() => {
            persistence.request("characters", () => "board 1")
            persistence.request("progress", () => "progress 1")
        })

        full = false
        persistence.request("store", () => "store 2")

        expect(Object.fromEntries(data)).toEqual({ characters: "board 1", progress: "progress 1", store: "store 2" })
    })

    it("retries a transition that could not be saved together with the next save, never a part of it", () => {
        const { data, storage } = recordingStorage({ characters: "old board", progress: "old progress" })
        let journalFull = true
        const failing = { ...storage, setItem: (key: string, value: string) => (journalFull && key === RUN_JOURNAL_KEY ? quota() : storage.setItem(key, value)) }
        const persistence = new RunPersistence(() => failing)
        let gold = 10

        // a purchase: board and gold, but the journal does not fit
        persistence.batch(() => {
            persistence.request("characters", () => "bought board")
            persistence.request("progress", () => `gold ${gold}`)
        })
        expect(persistence.hasUnsavedChanges).toBe(true)

        // a later, smaller save (only the progress) would fit alone: it is not written without the purchase
        gold = 7
        persistence.request("progress", () => `gold ${gold}`)
        expect(Object.fromEntries(data)).toEqual({ characters: "old board", progress: "old progress" })

        // with room again, the next save writes both transitions at once
        journalFull = false
        persistence.request("progress", () => `gold ${gold}`)
        expect(Object.fromEntries(data)).toEqual({ characters: "bought board", progress: "gold 7" })
        expect(persistence.hasUnsavedChanges).toBe(false)
    })

    it("drops the writes kept for a replaced state, keeping the durable journal", () => {
        const { data, storage } = recordingStorage({ progress: "saved progress" })
        let journalFull = true
        const failing = { ...storage, setItem: (key: string, value: string) => (journalFull && key === RUN_JOURNAL_KEY ? quota() : storage.setItem(key, value)) }
        const persistence = new RunPersistence(() => failing)
        persistence.batch(() => {
            persistence.request("bench", () => "replaced bench")
            persistence.request("progress", () => "replaced progress")
        })

        persistence.discardPending()
        journalFull = false
        persistence.request("progress", () => "reloaded progress")

        expect(persistence.hasUnsavedChanges).toBe(false)
        expect(Object.fromEntries(data)).toEqual({ progress: "reloaded progress" })
    })

    it("reads only the valid entries of the history", () => {
        const valid = { floor: 3, finishedAt: 1, comp: [], augments: [] }
        const { persistence } = recordingStorage({ [GAME_RECORDS_KEY]: JSON.stringify([valid, null, 4, [], { ...valid, floor: 5, runId: "run-a" }]) })

        expect(persistence.readRecords().map((record) => record.floor)).toEqual([3, 5])
        persistence.appendRecord({ ...valid, floor: 8, runId: "run-a" } as GameRecord)
        expect(persistence.readRecords().map((record) => record.floor)).toEqual([3, 8])
    })

    it("a new game keeps the history of a commit that was not copied yet", () => {
        const earlier = { floor: 3, finishedAt: 1, comp: [], augments: [] }
        const finished = { floor: 12, finishedAt: 2, comp: [], augments: [], runId: "run-a" }
        const { data, persistence } = recordingStorage({
            [GAME_RECORDS_KEY]: JSON.stringify([earlier]),
            progress: "old progress",
            characters: "old board",
            [RUN_JOURNAL_KEY]: JSON.stringify({ [GAME_RECORDS_KEY]: JSON.stringify([earlier, finished]), progress: "new run" }),
        })

        expect(persistence.clearRun()).toBe(true)

        expect(persistence.readRecords().map((record) => record.floor)).toEqual([3, 12])
        expect([...data.keys()]).toEqual([GAME_RECORDS_KEY])
    })

    it("a new game that can't save the pending history keeps it for the next load", () => {
        const finished = { floor: 12, finishedAt: 2, comp: [], augments: [], runId: "run-a" }
        const { data, storage } = recordingStorage({
            progress: "old progress",
            [RUN_JOURNAL_KEY]: JSON.stringify({ [GAME_RECORDS_KEY]: JSON.stringify([finished]), progress: "new run" }),
        })
        let full = true
        const failing = { ...storage, setItem: (key: string, value: string) => (full && key === GAME_RECORDS_KEY ? quota() : storage.setItem(key, value)) }
        const persistence = new RunPersistence(() => failing)

        persistence.clearRun()

        expect(data.has("progress")).toBe(false)
        expect(JSON.parse(data.get(RUN_JOURNAL_KEY)!)).toEqual({ [GAME_RECORDS_KEY]: JSON.stringify([finished]) })
        full = false
        persistence.recover()
        expect(persistence.readRecords().map((record) => record.floor)).toEqual([12])
        expect([...data.keys()]).toEqual([GAME_RECORDS_KEY])
    })

    it("a new game removes nothing while run writes are suspended", () => {
        const { data, persistence } = recordingStorage({ progress: "real" })
        setRunStorageWritesSuspended(true)

        expect(persistence.clearRun()).toBe(false)

        setRunStorageWritesSuspended(false)
        expect(data.get("progress")).toBe("real")
    })

    it("writes nothing when building one of the values fails", () => {
        const { writes, persistence } = recordingStorage()

        persistence.batch(() => {
            persistence.request("characters", () => "board")
            persistence.request("progress", () => {
                throw new Error("broken state")
            })
        })

        expect(writes).toEqual([])
    })

    it("records a run once, whatever the number of times its end is saved", () => {
        const { persistence } = recordingStorage()
        const record = (floor: number) => ({ floor, finishedAt: floor, comp: [], augments: [], runId: "run-a" }) as GameRecord

        persistence.appendRecord(record(4))
        persistence.appendRecord(record(4))
        persistence.appendRecord({ ...record(9), runId: "run-b" })

        expect(persistence.readRecords().map((saved) => [saved.runId, saved.floor])).toEqual([
            ["run-a", 4],
            ["run-b", 9],
        ])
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
