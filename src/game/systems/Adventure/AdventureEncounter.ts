import type { AdventureCommand, Phase } from "./AdventureTypes"

export class AdventureEncounter {
    phase: Phase = "playing"
    command?: AdventureCommand
    private latest = 0
    constructor(
        readonly id: string,
        readonly playerId: string,
    ) {}
    submit(cmd: AdventureCommand) {
        if (this.phase !== "playing" || cmd.encounterId !== this.id || cmd.playerId !== this.playerId || cmd.sequence <= this.latest) return
        this.latest = cmd.sequence
        this.command = cmd
    }
    toggle() {
        if (this.phase === "playing") this.phase = "paused"
        else if (this.phase === "paused") this.phase = "playing"
        this.command = undefined
    }
    finish(alive: boolean) {
        if (this.phase === "playing") this.phase = alive ? "victory" : "defeat"
        this.command = undefined
    }
}
