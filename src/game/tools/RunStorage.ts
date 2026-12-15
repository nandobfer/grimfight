/**
 * Local-storage keys that make up the current run, and the single writer for them.
 * Debug tooling that plays throwaway rounds suspends writes instead of backing up and
 * restoring keys, so it never overwrites a save written meanwhile by another tab.
 * Run records ("gamerecords") are history, not run state, and are never touched.
 */

export const RUN_STORAGE_KEYS = ["progress", "characters", "bench", "store"] as const

export type RunStorageKey = (typeof RUN_STORAGE_KEYS)[number]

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
export function writeRunStorage(key: RunStorageKey, value: string, storage: StorageLike = localStorage): boolean {
    if (runWritesSuspended) return false
    storage.setItem(key, value)
    return true
}
