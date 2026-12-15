/**
 * Local-storage keys that make up the current run, and a backup/restore helper
 * used by debug tooling that needs to play rounds without keeping their effects.
 * Run records ("gamerecords") are history, not run state, and are never touched.
 */

export const RUN_STORAGE_KEYS = ["progress", "characters", "bench", "store"] as const

export type RunStorageKey = (typeof RUN_STORAGE_KEYS)[number]

export type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">

/** Raw value of every run key; null means the key did not exist. */
export type RunStorageBackup = Record<RunStorageKey, string | null>

let runWritesSuspended = false

/**
 * While suspended, run state is kept only in memory: every run write is dropped so
 * throwaway play (the debug soak script) can never replace the real save, even if
 * the page is closed before the soak restores anything. Module state, so a page
 * reload always starts with writes enabled.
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

export function backupRunStorage(storage: StorageLike): RunStorageBackup {
    const backup = {} as RunStorageBackup
    for (const key of RUN_STORAGE_KEYS) {
        backup[key] = storage.getItem(key)
    }
    return backup
}

/** Put every run key back exactly as backed up, removing keys that were absent. Not affected by write suspension. */
export function restoreRunStorage(storage: StorageLike, backup: RunStorageBackup): void {
    for (const key of RUN_STORAGE_KEYS) {
        const value = backup[key]
        if (value === null || value === undefined) {
            storage.removeItem(key)
        } else {
            storage.setItem(key, value)
        }
    }
}
