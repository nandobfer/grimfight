import { GAME_RECORDS_KEY, RUN_STORAGE_KEYS, type StorageLike } from "../game/tools/RunStorage"
import { GRAPHICS_PRESET_STORAGE_KEY } from "../game/systems/Graphics/GraphicsQuality"
import { desktop } from "./desktop"

/** The only door to saved data: files on desktop, `localStorage` in the browser. */
export function gameStorage(): StorageLike {
    return desktop()?.storage ?? localStorage
}

const isGameKey = (key: string) =>
    [...RUN_STORAGE_KEYS, GAME_RECORDS_KEY, GRAPHICS_PRESET_STORAGE_KEY].includes(key) || key.startsWith("grimfight:")

/**
 * Moves saves left in the app's own `localStorage` to files, once. Copied keys leave
 * `localStorage`, so a run ended later never comes back from there.
 */
export function migrateLocalStorage(): void {
    const files = desktop()?.storage
    if (!files || files.keys().length > 0) return
    const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? "").filter(isGameKey)
    try {
        for (const key of keys) files.setItem(key, localStorage.getItem(key) ?? "")
    } catch (error) {
        // All or nothing: a partial copy would look like a finished migration next time.
        console.error("Error moving the saves to files; the originals are kept:", error)
        for (const key of files.keys()) files.removeItem(key)
        return
    }
    for (const key of keys) localStorage.removeItem(key)
}
