import { gameStorage } from "../../platform/gameStorage"

/**
 * Local-storage keys that make up the current run, and the single writer for them.
 * Debug tooling that plays throwaway rounds suspends writes instead of backing up and
 * restoring keys, so it never overwrites a save written meanwhile by another tab.
 * Run records ("gamerecords") are history, not run state: a new run never clears them, and they
 * are only appended (through the same suspendable writer) when a run ends.
 */

/** Pending multi-key commit of the run (see RunPersistence): part of the run, cleared with it. */
export const RUN_JOURNAL_KEY = "runjournal"

export const RUN_STORAGE_KEYS = ["progress", "characters", "bench", "store", RUN_JOURNAL_KEY] as const

export type RunStorageKey = (typeof RUN_STORAGE_KEYS)[number]

/** History of finished runs. */
export const GAME_RECORDS_KEY = "gamerecords"

/** Every key the run writer may write: the run keys and the run history. */
export type RunWriteKey = RunStorageKey | typeof GAME_RECORDS_KEY

export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">

let runWritesSuspended = false

/**
 * While suspended, run state is kept only in memory: every run write from this page is
 * dropped so throwaway play (the debug soak script) can never replace the real save, even
 * if the page is closed mid-session. Module state, so a page reload always starts with
 * writes enabled.
 */
export function setRunStorageWritesSuspended(suspended: boolean): void {
    runWritesSuspended = suspended
}

export function areRunStorageWritesSuspended(): boolean {
    return runWritesSuspended
}

/** Write one run key unless run writes are suspended. Returns whether it was written. */
export function writeRunStorage(key: RunWriteKey, value: string, storage: StorageLike = gameStorage()): boolean {
    if (runWritesSuspended) return false
    storage.setItem(key, value)
    return true
}

/** Remove one run key unless run writes are suspended. Returns whether it was removed. */
export function removeRunStorage(key: RunStorageKey, storage: StorageLike = gameStorage()): boolean {
    if (runWritesSuspended) return false
    storage.removeItem(key)
    return true
}
