import { syncLunarTrail } from "../../fx/LunarTrail"
import type { Creature } from "../../creature/Creature"
import { Projectile } from "./Projectile"
import { configureShot } from "../../fx/LunarCombatGeometry"
import { FxSprite } from "../../fx/FxSprite"
import { lunarSounds } from "../../systems/Audio/LunaAudio"
import { combatNow } from "../../systems/CombatClock"

export type LunarKind = "arrow" | "orb" | "arcane"
export class LunarArrow extends Projectile {
    private readonly launchAt: number
    remainingWait(fallbackDelta = 0) {
        return Math.max(0, this.scene.combatClock ? this.launchAt - combatNow(this.scene) : this.wait - fallbackDelta)
    }
    /** Contact audio and damage notifications are emitted synchronously inside takeDamage. */
    private static contact?: LunarArrow
    static resolvingFrom(actor: Creature) {
        return this.contact?.owner === actor
    }
    static resolving(target: Creature, actor?: Creature, drain = false) {
        const shot = this.contact
        return !!shot && (drain ? shot.owner : shot.victim) === target && (!actor || actor === shot.owner)
    }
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
        this.launchAt = combatNow(owner.scene) + wait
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
        const previous = LunarArrow.contact
        LunarArrow.contact = this
        try {
            this.scene.audioDirector?.emit(lunarSounds.contact, target, this.owner, true, target)
            const crit = this.owner.tryCrit()
            const value = this.power * (crit ? Math.max(1, this.owner.critDamageMultiplier) : 1)
            target.takeDamage(value, this.owner, "holy", crit, true, "Aljava Celestial")
        } finally {
            LunarArrow.contact = previous
        }
        this.destroy()
    }
}
