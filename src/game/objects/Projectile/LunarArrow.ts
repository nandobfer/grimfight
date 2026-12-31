import { syncLunarTrail } from "../../fx/LunarTrail"
import type { Creature } from "../../creature/Creature"
import { Projectile } from "./Projectile"
import { configureShot } from "../../fx/LunarCombatGeometry"
import { FxSprite } from "../../fx/FxSprite"
import { lunarSounds } from "../../systems/Audio/LunaAudio"

export type LunarKind = "arrow" | "orb" | "arcane"
export class LunarArrow extends Projectile {
    syncTrail() {
        if (this.kind === "arcane" && !this.wait && this.active) syncLunarTrail(this)
    }
    override destroyOnWallHit = true
    override speed = 420
    protected override get individualShot() {
        return this.kind !== "arcane"
    }
    constructor(
        owner: Creature,
        public victim: Creature,
        readonly kind: LunarKind,
        readonly power: number,
        public wait: number,
        readonly bend: number,
        readonly volley: number,
    ) {
        super(owner.scene, owner.x, owner.y, owner, "luna-" + kind, kind === "arrow" ? "normal" : "holy", {
            autoPlayVisual: true,
            flipX: false,
            managedVolley: true,
        })
        configureShot(this, kind)
        if (kind === "orb") this.heroShot = { launch: "holyFlight", contact: "holyTouch" }
    }
    suspend(x: number, y: number) {
        this.body.enable = false
        this.setPosition(x, y)
            .setVisible(true)
            .setActive(true)
            .setAlpha(1 - (0.6 * this.wait) / 450)
    }
    protected override canHit(enemy: Creature) {
        return !this.wait && enemy === this.victim && enemy.health > 0 && enemy.canBeTargeted && super.canHit(enemy)
    }
    override onHit(target: Creature) {
        if (!this.canHit(target)) return
        new FxSprite(this.scene, target.x, target.y, "luna-impact", 1).setScale(0.2)
        if (this.kind !== "arcane") return super.onHit(target)
        this.scene.audioDirector?.emit(lunarSounds.contact, target, this.owner, true, target)
        const crit = this.owner.tryCrit()
        const value = this.power * (crit ? Math.max(1, this.owner.critDamageMultiplier) : 1)
        target.takeDamage(value, this.owner, "holy", crit, true, "Aljava Celestial")
        this.destroy()
    }
}
