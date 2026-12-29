import { thematic } from "./TempleAbyssAudioCatalog"
import { species16 } from "./DragonsLairCatalog"
import type { Creature } from "../../creature/Creature"
import { signature } from "./BestiaryAudio"

export class BestiaryMovement {
    private x = 0
    private y = 0
    private last?: number
    private stride = 0
    private next = 0

    reset() {
        this.last = undefined
        this.stride = this.next = 0
    }
    update(u: Creature) {
        const scene = u.scene
        const velocity = u.body?.velocity
        if (!scene?.audioDirector || scene.isAdventureReplica || scene.state !== "fighting" ||
            !u.active || u.frozen || u.rooted || u.moveLocked ||
            (!u.moving && !(u.control && (thematic(u.name) || Object.prototype.hasOwnProperty.call(species16,u.name)))) || !velocity ||
            (!velocity.x && !velocity.y) || u.control?.motion?.step) return this.reset()
        const key = signature(u.name)?.step
        if (!key) return
        const now = scene.combatClock.nowMs
        const elapsed = now - (this.last ?? now)
        const d = Math.hypot(u.x-this.x, u.y-this.y)
        this.last = now
        this.x = u.x
        this.y = u.y
        if (elapsed <= 0 || d > Math.hypot(velocity.x,velocity.y)*elapsed/1000 + 6) {
            this.stride = 0
            return
        }
        this.stride += d
        if (d && this.stride >= 18 && now >= this.next) {
            this.stride = 0
            this.next = now + 260
            scene.audioDirector.emit(key,u,u)
        }
    }
}
