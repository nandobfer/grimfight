import type { GameRecord } from "../GameRecord"
import {
    areRunStorageWritesSuspended,
    GAME_RECORDS_KEY,
    removeRunStorage,
    RUN_JOURNAL_KEY,
    RunWriteKey,
    StorageLike,
    writeRunStorage,
} from "../../tools/RunStorage"

export { GAME_RECORDS_KEY, RUN_JOURNAL_KEY }

export type RunReadStatus = "absent" | "corrupt" | "ok"

export interface RunRead {
    status: RunReadStatus
    value: unknown
}

/** Builds the value of one key from the current state, at the moment it is written. */
export type RunValueProducer = () => string

/** Keys holding run data (the journal itself is bookkeeping). */
export type RunDataKey = Exclude<RunWriteKey, typeof RUN_JOURNAL_KEY>

/**
 * Write order of a commit: the progress goes last because its run record reads the board that
 * was just written.
 */
const COMMIT_ORDER: readonly RunDataKey[] = ["characters", "bench", "store", GAME_RECORDS_KEY, "progress"]

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value)
}

/**
 * Single writer of the run keys (progress, board, bench, store) and of the run history.
 *
 * - Outside a batch, a write request is written at once.
 * - Inside `batch`, requests are only remembered (the latest per key) and each key is produced
 *   once when the outermost batch ends, already with the final state. If the batch throws,
 *   nothing it requested is written: the storage keeps the last complete state.
 * - A commit of more than one key is atomic: the whole set is first written as one journal
 *   entry (a single `setItem`), then copied to the keys, then the journal is removed. If the
 *   journal can't be written (quota), no key changes; if a key write fails afterwards, the journal
 *   stays and every read sees the complete new state until `recover` finishes the copy.
 * - Inside `hydrate`, ordinary requests are ignored (they would persist a half-loaded run); only
 *   explicit repairs of the data being loaded are written, once, at the end.
 *
 * Every write goes through the suspendable run writer, so debug sessions that suspend run writes
 * keep the real save (and the history) untouched.
 */
export class RunPersistence {
    private depth = 0
    private hydrating = false
    private readonly queued = new Map<RunDataKey, RunValueProducer>()

    constructor(private readonly storage: () => StorageLike = () => localStorage) {}

    get isHydrating(): boolean {
        return this.hydrating
    }

    /** Whether requests are being deferred to the end of a batch. */
    get isBatching(): boolean {
        return this.depth > 0
    }

    /** Compatibility switch for code that toggles the hydration guard by hand. */
    setHydrating(hydrating: boolean): void {
        this.hydrating = hydrating
    }

    /** Persists the key from the current state; deferred inside a batch, ignored while hydrating. */
    request(key: RunDataKey, produce: RunValueProducer): void {
        if (this.hydrating) return
        this.enqueue(key, produce)
    }

    /** Persists a repair of loaded data; unlike `request`, it is kept while hydrating. */
    repair(key: RunDataKey, produce: RunValueProducer): void {
        this.enqueue(key, produce)
    }

    /** Runs `transition` writing each requested key once at the end, or nothing if it throws. */
    batch<T>(transition: () => T): T {
        this.depth += 1
        let result: T
        try {
            result = transition()
        } catch (error) {
            this.depth -= 1
            if (this.depth === 0) this.queued.clear()
            throw error
        }

        this.depth -= 1
        if (this.depth === 0) this.flush()
        return result
    }

    /** Loads saved data without persisting partial state; repairs are written once at the end. */
    hydrate<T>(load: () => T): T {
        const wasHydrating = this.hydrating
        this.hydrating = true
        try {
            return this.batch(load)
        } finally {
            this.hydrating = wasHydrating
        }
    }

    /** Finishes a commit whose key writes were interrupted (called before loading the run). */
    recover(): void {
        if (areRunStorageWritesSuspended()) return
        const journal = this.readJournal()
        if (journal) this.applyJournal(journal)
    }

    /** Reads one key (from a pending commit first), telling a missing key apart from an unreadable one. */
    read(key: RunDataKey): RunRead {
        let data: string | null
        const journal = this.readJournal()
        if (journal && key in journal) {
            data = journal[key]
        } else {
            try {
                data = this.storage().getItem(key)
            } catch (error) {
                console.error(`Error reading ${key}:`, error)
                return { status: "corrupt", value: undefined }
            }
        }
        if (data === null) return { status: "absent", value: undefined }

        try {
            return { status: "ok", value: JSON.parse(data) as unknown }
        } catch {
            console.error(`Saved ${key} is not valid JSON`)
            return { status: "corrupt", value: undefined }
        }
    }

    readRecords(): GameRecord[] {
        const { value } = this.read(GAME_RECORDS_KEY)
        return Array.isArray(value) ? (value as GameRecord[]) : []
    }

    /**
     * Adds a finished run to the history, keeping every record already saved. Idempotent per run:
     * a record with the same `runId` replaces the previous one instead of adding another. Inside a
     * batch it is committed together with the rest of the transition, or not at all.
     */
    appendRecord(record: GameRecord): void {
        this.enqueue(GAME_RECORDS_KEY, () => {
            const records = this.readRecords().filter((saved) => !record.runId || saved.runId !== record.runId)
            records.push(record)
            return JSON.stringify(records)
        })
    }

    private enqueue(key: RunDataKey, produce: RunValueProducer): void {
        if (this.depth > 0) {
            this.queued.set(key, produce)
            return
        }
        this.commit([[key, produce]])
    }

    private flush(): void {
        const producers = COMMIT_ORDER.filter((key) => this.queued.has(key)).map((key) => [key, this.queued.get(key) as RunValueProducer] as const)
        this.queued.clear()
        this.commit(producers)
    }

    /** Writes every key of one transition, or none of them. */
    private commit(producers: ReadonlyArray<readonly [RunDataKey, RunValueProducer]>): void {
        if (producers.length === 0 || areRunStorageWritesSuspended()) return

        const entries: Array<[RunDataKey, string]> = []
        try {
            for (const [key, produce] of producers) entries.push([key, produce()])
        } catch (error) {
            console.error("Error building the save; the previous save is kept:", error)
            return
        }

        const storage = this.storage()
        const pending = this.readJournal()
        if (!pending && entries.length === 1) {
            // a single key is written by a single setItem: already atomic
            const [[key, value]] = entries
            try {
                writeRunStorage(key, value, storage)
            } catch (error) {
                console.error(`Error saving ${key}; the previous save is kept:`, error)
            }
            return
        }

        const journal: Record<string, string> = { ...(pending ?? {}), ...Object.fromEntries(entries) }
        try {
            writeRunStorage(RUN_JOURNAL_KEY, JSON.stringify(journal), storage)
        } catch (error) {
            console.error("Error saving the run; the previous save is kept:", error)
            return
        }
        this.applyJournal(journal)
    }

    /** Copies a journaled commit to its keys and drops the journal once every key is written. */
    private applyJournal(journal: Record<string, string>): void {
        const storage = this.storage()
        for (const key of COMMIT_ORDER) {
            if (!(key in journal)) continue
            try {
                writeRunStorage(key, journal[key], storage)
            } catch (error) {
                // the journal stays: reads keep seeing the complete commit until `recover`
                console.error(`Error saving ${key}; the run is kept in the pending commit:`, error)
                return
            }
        }
        try {
            removeRunStorage(RUN_JOURNAL_KEY, storage)
        } catch (error) {
            console.error("Error clearing the pending commit:", error)
        }
    }

    private readJournal(): Record<string, string> | undefined {
        let raw: string | null
        try {
            raw = this.storage().getItem(RUN_JOURNAL_KEY)
        } catch {
            return undefined
        }
        if (raw === null) return undefined

        let parsed: unknown
        try {
            parsed = JSON.parse(raw)
        } catch {
            return undefined
        }
        if (!isRecord(parsed)) return undefined

        const journal: Record<string, string> = {}
        for (const key of COMMIT_ORDER) {
            if (typeof parsed[key] === "string") journal[key] = parsed[key] as string
        }
        return journal
    }
}

/** Owner that may carry the run writer (the scene); plain doubles in tests may not. */
export interface RunPersistenceOwner {
    runPersistence?: RunPersistence
}

/** Persists one run key through the owner's writer, or directly when there is none. */
export function requestRunWrite(owner: RunPersistenceOwner | undefined, key: RunDataKey, produce: RunValueProducer): void {
    if (owner?.runPersistence) {
        owner.runPersistence.request(key, produce)
        return
    }
    try {
        writeRunStorage(key, produce())
    } catch (error) {
        console.error(`Error saving ${key}:`, error)
    }
}

/** Repair write of loaded data (kept while hydrating). */
export function repairRunWrite(owner: RunPersistenceOwner | undefined, key: RunDataKey, produce: RunValueProducer): void {
    if (owner?.runPersistence) {
        owner.runPersistence.repair(key, produce)
        return
    }
    requestRunWrite(undefined, key, produce)
}

/** Runs a transition as one batch of the owner's writer (or plainly without one). */
export function runBatch<T>(owner: RunPersistenceOwner | undefined, transition: () => T): T {
    return owner?.runPersistence ? owner.runPersistence.batch(transition) : transition()
}

/** Reads one run key through the owner's writer, or from local storage. */
export function readRunKey(owner: RunPersistenceOwner | undefined, key: RunDataKey): RunRead {
    return (owner?.runPersistence ?? new RunPersistence()).read(key)
}
