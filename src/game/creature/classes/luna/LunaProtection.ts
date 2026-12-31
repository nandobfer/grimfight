import { FxSprite } from "../../../fx/FxSprite"
import type { Creature } from "../../Creature"

export class LunaProtection extends FxSprite {
    static readonly live = new WeakMap<Creature, LunaProtection>()
    amount = 0
    private constructor(private readonly unit: Creature) {
        super(unit.scene, unit.x, unit.y, "luna-shield", 1)
        this.body!.enable = false
        unit.on("shield-absorbed", this.absorb)
        for (const event of ["shield-broken", "died", "destroy"]) unit.once(event, this.close)
        unit.scene.events.on("postupdate", this.sync)
        this.once("destroy", () => {
            unit.off("shield-absorbed", this.absorb)
            for (const event of ["shield-broken", "died", "destroy"]) unit.off(event, this.close)
            this.scene?.events.off("postupdate", this.sync)
            LunaProtection.live.delete(unit)
        })
    }
    private close = () => this.destroy()
    private absorb = (value: number) => {
        this.amount -= value
        if (this.amount <= 0) this.close()
    }
    private sync = () => {
        const u = this.unit
        this.amount = Math.min(this.amount, u.shield)
        if (!u.active || this.amount <= 0) return this.close()
        this.setPosition(u.x, u.y)
            .setScale(u.scaleX / 2, u.scaleY / 2)
            .setDepth(u.depth + 1)
    }
    static show(u: Creature, value: number) {
        if (value <= 0 || !u.active || !u.shield) return
        const fx = this.live.get(u) ?? new LunaProtection(u)
        this.live.set(u, fx)
        fx.amount += value
        fx.sync()
    }
}
