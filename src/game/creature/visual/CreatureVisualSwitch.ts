/**
 * Switching migrated creatures between their rig atlas and their legacy visual (debug menu, GRI-36).
 * Pure (no Phaser): the visual is chosen when each creature is registered, so the switch stores the
 * choice and reloads the page; the run comes back through the normal saved-run hydration.
 */
import { loadLegacyCreatureVisuals, saveLegacyCreatureVisuals } from "./CreatureVisualMigration"
import type { StorageLike } from "../../tools/RunStorage"

export interface CreatureVisualSwitchHost {
    /**
     * Preparation is allowed: between rounds and with the last battle already resolved (the state
     * turns `idle` before the outcome is applied; see `RoundFlow.canPrepare`).
     */
    canPrepare(): boolean
    /** The soak script or the crowd scenario owns the run. */
    isDebugSessionActive(): boolean
    /** Persists the whole run (team and progress) before the page reloads; false when it did not reach the storage. */
    saveRun(): boolean
}

export interface CreatureVisualSwitchOptions {
    reload: () => void
    storage?: Pick<StorageLike, "getItem" | "setItem" | "removeItem">
}

/**
 * - `reloading`: the run and the choice were saved, the page reloads;
 * - `refused`: during a round, while its outcome is pending or during a debug session;
 * - `unchanged`: the choice is already stored;
 * - `run-not-saved` / `choice-not-saved`: a write failed, nothing reloads and the session goes on.
 */
export type CreatureVisualSwitchResult = "reloading" | "refused" | "unchanged" | "run-not-saved" | "choice-not-saved"

/** Preparation allowed and no debug session running: a reload then loses nothing of the run. */
export function canSwitchCreatureVisuals(host: Pick<CreatureVisualSwitchHost, "canPrepare" | "isDebugSessionActive">): boolean {
    return host.canPrepare() && !host.isDebugSessionActive()
}

/** Whether the set of creatures shown with their legacy visual differs from the stored one. */
export function legacyCreatureVisualsChanged(next: Iterable<string>, storage?: Pick<StorageLike, "getItem">): boolean {
    const current = loadLegacyCreatureVisuals(storage)
    const wanted = new Set(next)
    return current.size !== wanted.size || [...wanted].some((name) => !current.has(name))
}

/**
 * Saves the run, stores the legacy choice and reloads, in that order. The checks run right before
 * the switch, and the page only reloads once both writes are confirmed.
 */
export function switchCreatureVisuals(host: CreatureVisualSwitchHost, legacy: Iterable<string>, options: CreatureVisualSwitchOptions): CreatureVisualSwitchResult {
    const names = [...legacy]
    if (!canSwitchCreatureVisuals(host)) return "refused"
    if (!legacyCreatureVisualsChanged(names, options.storage)) return "unchanged"

    if (!host.saveRun()) return "run-not-saved"
    if (!saveLegacyCreatureVisuals(names, options.storage)) return "choice-not-saved"
    options.reload()
    return "reloading"
}

/** Message shown when a switch did not happen (none when it reloads). */
export function creatureVisualSwitchMessage(result: CreatureVisualSwitchResult): string | undefined {
    switch (result) {
        case "refused":
            return "Troca bloqueada: espere a rodada terminar de ser resolvida."
        case "run-not-saved":
            return "A partida não foi salva (armazenamento cheio ou indisponível). Nada foi trocado."
        case "choice-not-saved":
            return "A escolha do visual não foi salva. Nada foi trocado."
        default:
            return undefined
    }
}
