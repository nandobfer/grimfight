import type { Creature } from "../../creature/Creature"
import type { Point } from "./AudioCatalog"
import type { Voice } from "./AudioMixer"
import { during, occurrenceId } from "./CombatAudio"
import { targeted, type Gear } from "./ArtifactAudioCatalog"

export function activate(actor: Creature, key: Gear, target?: Creature, point: Point = target ?? actor, event: object = {}) {
    if (targeted.has(key) && !target) return
    actor.scene?.audioDirector?.emit?.(key,point,actor,false,target,occurrenceId(event))
}

/** Only the synchronous damage call may claim a finishing voice. Nested hits restore their parent. */
export class ArtifactAudio {
    private resolving?: number
    get currentOccurrence() { return this.resolving }
    private candidate?: Voice
    terminal?: Voice

    bind(id: number | undefined, voice: Voice) {
        if (id && this.resolving === id) this.candidate = voice
    }
    finish() {
        this.terminal = this.candidate
    }
    reset() {
        this.terminal?.stop()
        this.terminal = undefined
        this.candidate = undefined
    }
    resolve<T>(event: object, run: () => T) {
        const previous = this.resolving, parent = this.candidate
        this.resolving = occurrenceId(event)
        this.candidate = undefined
        try { return run() } finally {
            this.resolving = previous
            this.candidate = parent
        }
    }
}

export function gearHit<T>(actor: Creature, key: Gear, victim: Creature, run: () => T, event: object = {}) {
    const audio = actor.scene?.audioDirector?.artifacts
    const hit = () => during(actor,{specific:key,victim,occurrence:event},run)
    return audio instanceof ArtifactAudio ? audio.resolve(event,hit) : hit()
}

/** One spatial signature for the entire shape. Individual defenses still belong to S02. */
export function gearArea(actor: Creature, key: Gear, victim: Creature | undefined, point: Point, run: () => void) {
    const audio = actor.scene?.audioDirector?.artifacts
    if (!victim) return run()
    const event = {}
    const resolve = () => {
        activate(actor,key,victim,point,event)
        during(actor,{defensesOnly:true,occurrence:event},run)
    }
    if (audio instanceof ArtifactAudio) audio.resolve(event,resolve)
    else resolve()
}

const recovery = new WeakMap<object,Gear>()
export function gearRecovery<T extends object>(key: Gear, plot: T) {
    recovery.set(plot,key)
    return plot
}
export function confirmRecovery(unit: Creature, plot: {healer:Creature}) {
    const key = recovery.get(plot)
    if (!key) return false
    // Wit's End already embeds the return in its contact.
    if (key !== "witsend") activate(plot.healer,key,key==="hextechgunblade" ? unit : undefined)
    return true
}
