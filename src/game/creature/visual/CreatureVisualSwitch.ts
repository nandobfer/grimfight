/**
 * Switching migrated creatures between their rig atlas and their legacy visual (debug menu, GRI-36).
 * Pure (no Phaser): the visual is chosen when each creature is registered, so the switch stores the
 * choice and reloads the page; the run comes back through the normal saved-run hydration.
 */
import { loadLegacyCreatureVisuals, saveLegacyCreatureVisuals } from "./CreatureVisualMigration"
import type { StorageLike } from "../../tools/RunStorage"

export interface CreatureVisualSwitchHost {
    /** Round state of the scene: the switch only happens between rounds. */
    readonly state: string
    /** The soak script or the crowd scenario owns the run. */
    isDebugSessionActive(): boolean
    /** Persists the current run (progress and team) before the page reloads. */
    saveRun(): void
}

export interface CreatureVisualSwitchOptions {
    reload: () => void
    storage?: Pick<StorageLike, "getItem" | "setItem" | "removeItem">
}

/** Between rounds and with no debug session running: a reload then loses nothing of the run. */
export function canSwitchCreatureVisuals(host: Pick<CreatureVisualSwitchHost, "state" | "isDebugSessionActive">): boolean {
    return host.state === "idle" && !host.isDebugSessionActive()
}

/** Whether the set of creatures shown with their legacy visual differs from the stored one. */
export function legacyCreatureVisualsChanged(next: Iterable<string>, storage?: Pick<StorageLike, "getItem">): boolean {
    const current = loadLegacyCreatureVisuals(storage)
    const wanted = new Set(next)
    return current.size !== wanted.size || [...wanted].some((name) => !current.has(name))
}

/**
 * Saves the run, stores the legacy choice and reloads. Refused (returns false, nothing written) during
 * a round, during a debug session, when nothing changed or when the choice cannot be stored.
 */
export function switchCreatureVisuals(host: CreatureVisualSwitchHost, legacy: Iterable<string>, options: CreatureVisualSwitchOptions): boolean {
    const names = [...legacy]
    if (!canSwitchCreatureVisuals(host)) return false
    if (!legacyCreatureVisualsChanged(names, options.storage)) return false

    host.saveRun()
    if (!saveLegacyCreatureVisuals(names, options.storage)) return false
    options.reload()
    return true
}
