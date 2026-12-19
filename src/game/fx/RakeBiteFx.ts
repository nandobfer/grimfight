import type { Creature } from "../creature/Creature"
import { FxSprite } from "./FxSprite"
import { natureVisuals } from "./visual/EffectVisualRegistry"

export class RakeBiteFx extends FxSprite {
    private pendingContact?: Creature
    private endAfterContact = false

    constructor(victim: Creature) {
        super(victim.scene, victim.x, victim.y, natureVisuals.bite.textureKey, 1)
        this.setDepth(victim.depth + 10)
        this.scene.perRoundFx.add(this)
        this.pendingContact = victim
        const { events } = this.scene
        const rendered = () => {
            this.pendingContact = undefined
            if (this.endAfterContact) this.cleanup()
        }
        const shutdown = () => this.cleanup()
        events.once("render", rendered)
        events.once("shutdown", shutdown)
        this.lifecycle.addDisposer(() => {
            this.pendingContact = undefined
            events.off("render", rendered)
            events.off("shutdown", shutdown)
        })
    }

    protected override onLifecycleEnd() {
        // A lethal first tick can trigger idle before the cameras draw the contact.
        if (this.pendingContact && !this.pendingContact.active) {
            this.endAfterContact = true
            return
        }
        super.onLifecycleEnd()
    }
}
