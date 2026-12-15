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

export function backupRunStorage(storage: StorageLike): RunStorageBackup {
    const backup = {} as RunStorageBackup
    for (const key of RUN_STORAGE_KEYS) {
        backup[key] = storage.getItem(key)
    }
    return backup
}

/** Put every run key back exactly as backed up, removing keys that were absent. */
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
