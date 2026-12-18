import type { GameRecord } from "../GameRecord"
import {
    areRunStorageWritesSuspended,
    GAME_RECORDS_KEY,
    removeRunStorage,
    RUN_JOURNAL_KEY,
    RUN_STORAGE_KEYS,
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
export type RunValueProducer = (charactersJson?: string) => string

/** Keys holding run data (the journal itself is bookkeeping). */
export type RunDataKey = Exclude<RunWriteKey, typeof RUN_JOURNAL_KEY>

/**
 * Produce the board before progress so the record can use this attempt's board, even on retry.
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
    /** Keys of transitions whose write failed: written together with the next commit. */
    private unsaved = new Map<RunDataKey, RunValueProducer>()
    /** Whether the last commit reached the storage (written, or journaled for recovery). */
    private lastCommitWritten = true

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

    /**
     * Runs `transition` as one batch and confirms that the whole run is in the storage afterwards:
     * false when the commit could not be built or written, when writes are suspended, or when an
     * earlier failed transition is still kept only in memory. Callers that are about to drop the
     * in-memory run (a page reload) must not continue on false.
     */
    persist(transition: () => void): boolean {
        if (this.depth > 0 || this.hydrating) return false
        this.lastCommitWritten = true
        this.batch(transition)
        return this.lastCommitWritten && !this.hasUnsavedChanges && !areRunStorageWritesSuspended()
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

    /**
     * Drops the writes kept in memory for a state that is being replaced by the saved run (scene
     * (re)load): their producers read objects of the run that is discarded. Only the durable
     * journal is recovered from storage.
     */
    discardPending(): void {
        this.unsaved = new Map()
        if (this.depth === 0) this.queued.clear()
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

    /** The saved run history; entries that are not records (null, numbers, lists) are left out. */
    readRecords(): GameRecord[] {
        const { value } = this.read(GAME_RECORDS_KEY)
        return Array.isArray(value) ? (value.filter(isRecord) as unknown as GameRecord[]) : []
    }

    /**
     * Removes the saved run ("New Game"). The run history of a commit that was not fully copied
     * yet is written first, so a finished run is never lost with the run keys. Returns whether the
     * run keys were removed (nothing is touched while run writes are suspended).
     */
    clearRun(): boolean {
        if (areRunStorageWritesSuspended()) return false
        const storage = this.storage()
        const journal = this.readJournal()
        if (journal && GAME_RECORDS_KEY in journal) {
            try {
                writeRunStorage(GAME_RECORDS_KEY, journal[GAME_RECORDS_KEY], storage)
            } catch (error) {
                // the journal (with the history) is kept; only the run keys are cleared
                console.error("Error saving the run history; the pending commit is kept:", error)
                this.clearRunKeys(storage, true)
                this.unsaved.clear()
                return true
            }
        }
        this.clearRunKeys(storage, false)
        this.unsaved.clear()
        return true
    }

    private clearRunKeys(storage: StorageLike, keepJournal: boolean): void {
        for (const key of RUN_STORAGE_KEYS) {
            if (keepJournal && key === RUN_JOURNAL_KEY) continue
            removeRunStorage(key, storage)
        }
        if (keepJournal) {
            // what is left of the journal is only the history
            const journal = this.readJournal()
            if (journal?.[GAME_RECORDS_KEY] !== undefined) {
                writeRunStorage(RUN_JOURNAL_KEY, JSON.stringify({ [GAME_RECORDS_KEY]: journal[GAME_RECORDS_KEY] }), storage)
            }
        }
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

    /** Whether a transition could not be written yet (its keys go with the next save). */
    get hasUnsavedChanges(): boolean {
        return this.unsaved.size > 0
    }

    private enqueue(key: RunDataKey, produce: RunValueProducer): void {
        if (this.depth > 0) {
            this.queued.set(key, produce)
            return
        }
        this.commit(new Map([[key, produce]]))
    }

    private flush(): void {
        const producers = new Map(this.queued)
        this.queued.clear()
        this.commit(producers)
    }

    /**
     * Writes every key of one transition, or none of them. Keys of an earlier transition whose
     * write failed are retried in the same commit (built from the current state), so a later,
     * smaller save can never land without them.
     */
    private commit(requested: ReadonlyMap<RunDataKey, RunValueProducer>): void {
        if (requested.size === 0 || areRunStorageWritesSuspended()) return

        const merged = new Map([...this.unsaved, ...requested])
        const producers = COMMIT_ORDER.filter((key) => merged.has(key)).map((key) => [key, merged.get(key) as RunValueProducer] as const)

        const entries: Array<[RunDataKey, string]> = []
        try {
            let charactersJson: string | undefined
            for (const [key, produce] of producers) {
                const value = key === "progress" ? produce(charactersJson) : produce()
                if (key === "characters") charactersJson = value
                entries.push([key, value])
            }
        } catch (error) {
            console.error("Error building the save; the previous save is kept:", error)
            this.lastCommitWritten = false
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
                console.error(`Error saving ${key}; the previous save is kept and it is retried with the next save:`, error)
                this.unsaved = merged
                this.lastCommitWritten = false
                return
            }
            this.unsaved = new Map()
            this.lastCommitWritten = true
            return
        }

        const journal: Record<string, string> = { ...(pending ?? {}), ...Object.fromEntries(entries) }
        try {
            writeRunStorage(RUN_JOURNAL_KEY, JSON.stringify(journal), storage)
        } catch (error) {
            console.error("Error saving the run; the previous save is kept and it is retried with the next save:", error)
            this.unsaved = merged
            this.lastCommitWritten = false
            return
        }
        // journaled: from here every read sees the whole commit
        this.unsaved = new Map()
        this.lastCommitWritten = true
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
