import { GAME_RECORDS_KEY, RUN_STORAGE_KEYS, type StorageLike } from "../game/tools/RunStorage"
import { GRAPHICS_PRESET_STORAGE_KEY } from "../game/systems/Graphics/GraphicsQuality"
import { desktop, MIGRATED_KEY, MOVING_KEY } from "./desktop"

/** The move to files failed: this session keeps playing on the originals, still whole. */
let unmoved = false

/** The only door to saved data: files on desktop, `localStorage` in the browser. */
export function gameStorage(): StorageLike {
    return (unmoved ? undefined : desktop()?.storage) ?? localStorage
}

const isGameKey = (key: string) =>
    [...RUN_STORAGE_KEYS, GAME_RECORDS_KEY, GRAPHICS_PRESET_STORAGE_KEY].includes(key) || key.startsWith("grimfight:")

/**
 * Moves saves left in the app's own `localStorage` to files. Until `MIGRATED_KEY` is written the
 * originals are the truth, so a copy cut short by the process ending is simply done again. They
 * are removed only afterwards: a run ended later never comes back from there.
 *
 * A failed move may leave copies behind, and the session then goes on in the originals. The keys
 * are recorded before the first copy, so what the player erased meanwhile is erased from files too.
 * The record is a file as well: `localStorage` may be full, and then it only accepts removals.
 */
export function migrateLocalStorage(): void {
    const files = desktop()?.storage
    unmoved = false
    if (!files) return
    const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? "").filter(isGameKey)
    const moving = new Set<string>([...JSON.parse(files.getItem(MOVING_KEY) ?? "[]"), ...keys])
    try {
        if (files.getItem(MIGRATED_KEY) === null) {
            if (moving.size) files.setItem(MOVING_KEY, JSON.stringify([...moving]))
            for (const key of moving) {
                const value = localStorage.getItem(key)
                if (value === null) files.removeItem(key)
                else files.setItem(key, value)
            }
            files.setItem(MIGRATED_KEY, "1")
        }
    } catch (error) {
        console.error("Error moving the saves to files; the originals are kept:", error)
        // Without anything to move there is nothing to protect, and the game reports its own failed writes.
        unmoved = moving.size > 0
        return
    }
    try {
        if (files.getItem(MOVING_KEY) !== null) files.removeItem(MOVING_KEY)
    } catch (error) {
        // Already moved: the record means nothing anymore and is removed on another launch.
        console.error("Error removing the record of the move:", error)
    }
    for (const key of keys) localStorage.removeItem(key)
}
