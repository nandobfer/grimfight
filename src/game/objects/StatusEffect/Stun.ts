import { Condition } from "./Condition"
import type { Creature } from "../../creature/Creature"
export class Stun extends Condition {
    /** The immobilization ledger is shared; only actual ice grants Winter critical chance. */
    static withoutIce(target: Creature) {
        let stunned = false
        for (const layer of target.statusEffects ?? []) {
            if (layer instanceof Stun) stunned = true
            else if (layer instanceof Condition && layer.attributes.includes("frozen")) return false
        }
        return stunned
    }
    private stars?: Phaser.GameObjects.Image
    private flash?: Phaser.GameObjects.Image
    constructor(
        target: Creature,
        user: Creature,
        duration: number,
        private resumed = false,
    ) {
        super({ target, user, duration, attributes: ["frozen"], values: [true] })
    }
    override onApply() {
        super.onApply()
        const u = this.target
        if (u.scene.textures?.exists?.("legion-stun") && u.scene.add.image) {
            this.stars = u.scene.add.image(u.x, u.y - 42, "legion-stun", "legion-stun-0")
            if (!this.resumed) this.flash = u.scene.add.image(u.x, u.y, "legion-dust", "legion-dust-0")
            this.advance(0)
        }
    }
    protected override advance(_dt: number) {
        const u = this.target,
            t = this.totalTimePassed
        this.stars
            ?.setFrame("legion-stun-" + Math.floor((t / 40) % 12))
            .setPosition(u.x, u.y - 42)
            .setDepth(u.depth + 2)
            .setVisible(u.visible)
        this.flash
            ?.setVisible(t < 180 && u.visible)
            .setDepth(u.depth + 1)
            .setFrame("legion-dust-" + Math.min(11, Math.floor(t / 15)))
    }
    override onExpire() {
        this.stars?.destroy()
        this.flash?.destroy()
        super.onExpire()
    }
}
