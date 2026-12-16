/**
 * Single gate for the player's round starts (Space, the `fight` button). Phaser-free.
 *
 * A round can only be started by hand in idle and while no debug session (soak script,
 * crowd scenario) owns the run: those sessions build their own scene and start their
 * rounds themselves through `Game.startRound`, so a manual start would begin a fight
 * outside their measured window and the scheduled start would run a second time.
 */

export interface ManualRoundStartHost {
    state: string
    isDebugSessionActive(): boolean
    /** Returns whether the round started (`false`: the scene refused, e.g. a battle end is pending). */
    startRound(): boolean | void
}

export function canStartRoundManually(host: Pick<ManualRoundStartHost, "state" | "isDebugSessionActive">): boolean {
    return host.state === "idle" && !host.isDebugSessionActive()
}

/** Starts the round when allowed; returns whether it actually started. */
export function requestManualRoundStart(host: ManualRoundStartHost): boolean {
    if (!canStartRoundManually(host)) return false
    return host.startRound() !== false
}
