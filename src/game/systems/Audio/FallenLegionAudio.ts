import type { Creature } from "../../creature/Creature"
import { occurrenceId } from "./CombatAudio"
import type { legionSounds } from "./FallenLegionAudioCatalog"
export class FallenLegionAudio {
    private token = occurrenceId({})
    constructor(private u: Creature) {}
    play(key: keyof typeof legionSounds, target?: Creature) {
        const u = this.u
        u.scene.audioDirector?.emit(key, target ?? u, u, false, target, this.token)
    }
    stop() {
        this.u.scene?.audioDirector?.cancelCue?.(this.token)
        this.token = occurrenceId({})
    }
}
