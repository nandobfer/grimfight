import type { GameRecord } from "../GameRecord"
import { RunStorageKey, StorageLike, writeRunStorage } from "../../tools/RunStorage"

/** Run history: written once per finished run and never part of the run state. */
export const GAME_RECORDS_KEY = "gamerecords"

export type RunReadStatus = "absent" | "corrupt" | "ok"

export interface RunRead {
    status: RunReadStatus
    value: unknown
}

/** Builds the value of one key from the current state, at the moment it is written. */
export type RunValueProducer = () => string

/**
 * Write order at the end of a batch: the progress goes last because its run record reads the
 * board that was just written.
 */
const FLUSH_ORDER: readonly RunStorageKey[] = ["characters", "bench", "store", "progress"]

/**
 * Single writer of the run keys (progress, board, bench and store).
 *
 * - Outside a batch, a write request is written at once.
 * - Inside `batch`, requests are only remembered (the latest per key) and each key is produced
 *   and written once when the outermost batch ends, already with the final state. If the batch
 *   throws, nothing it requested is written: the storage keeps the last complete state.
 * - Inside `hydrate`, ordinary requests are ignored (they would persist a half-loaded run); only
 *   explicit repairs of the data being loaded are written, once, at the end.
 *
 * Every write goes through `writeRunStorage`, so debug sessions that suspend run writes keep
 * the real save untouched.
 */
export class RunPersistence {
    private depth = 0
    private hydrating = false
    private readonly queued = new Map<RunStorageKey, RunValueProducer>()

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
    request(key: RunStorageKey, produce: RunValueProducer): void {
        if (this.hydrating) return
        if (this.depth > 0) {
            this.queued.set(key, produce)
            return
        }
        this.write(key, produce)
    }

    /** Persists a repair of loaded data; unlike `request`, it is kept while hydrating. */
    repair(key: RunStorageKey, produce: RunValueProducer): void {
        if (this.depth > 0) {
            this.queued.set(key, produce)
            return
        }
        this.write(key, produce)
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

    /** Reads one key, telling a missing key apart from one that can't be parsed. */
    read(key: RunStorageKey | typeof GAME_RECORDS_KEY): RunRead {
        let data: string | null
        try {
            data = this.storage().getItem(key)
        } catch (error) {
            console.error(`Error reading ${key}:`, error)
            return { status: "corrupt", value: undefined }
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

    /** Appends a finished run to the history, keeping every record already saved. */
    appendRecord(record: GameRecord): void {
        const records = this.readRecords()
        records.push(record)
        try {
            this.storage().setItem(GAME_RECORDS_KEY, JSON.stringify(records))
        } catch (error) {
            console.error("Error saving game record:", error)
        }
    }

    private flush(): void {
        const keys = FLUSH_ORDER.filter((key) => this.queued.has(key))
        const producers = keys.map((key) => [key, this.queued.get(key) as RunValueProducer] as const)
        this.queued.clear()
        for (const [key, produce] of producers) this.write(key, produce)
    }

    private write(key: RunStorageKey, produce: RunValueProducer): void {
        try {
            writeRunStorage(key, produce(), this.storage())
        } catch (error) {
            console.error(`Error saving ${key}:`, error)
        }
    }
}

/** Owner that may carry the run writer (the scene); plain doubles in tests may not. */
export interface RunPersistenceOwner {
    runPersistence?: RunPersistence
}

/** Persists one run key through the owner's writer, or directly when there is none. */
export function requestRunWrite(owner: RunPersistenceOwner | undefined, key: RunStorageKey, produce: RunValueProducer): void {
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
export function repairRunWrite(owner: RunPersistenceOwner | undefined, key: RunStorageKey, produce: RunValueProducer): void {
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
export function readRunKey(owner: RunPersistenceOwner | undefined, key: RunStorageKey): RunRead {
    return (owner?.runPersistence ?? new RunPersistence()).read(key)
}
