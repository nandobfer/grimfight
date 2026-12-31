import type { Creature } from "../../creature/Creature"
import { Projectile } from "./Projectile"
import { configureShot } from "../../fx/LunarCombatGeometry"
import { FxSprite } from "../../fx/FxSprite"
import { lunarSounds } from "../../systems/Audio/LunaAudio"

export type LunarKind = "arrow" | "orb" | "arcane"
export class LunarArrow extends Projectile {
    private trail?: { x: number; y: number; sprite: Phaser.GameObjects.Sprite }[]

    /** Sample the actual path after Arcade moves the arrow. The three links have no physics bodies. */
    syncTrail() {
        if (this.kind !== "arcane" || this.wait || !this.active) return
        if (!this.trail) {
            this.trail = Array.from({ length: 3 }, (_, i) => {
                const sprite = this.scene.add.sprite(this.x, this.y, "luna-trail", "luna-trail-0")
                sprite.setVisible(false).setAlpha(0.9 - i * 0.28)
                this.scene.perRoundFx?.add(sprite)
                return { x: this.x, y: this.y, sprite }
            })
            this.once("destroy", () => {
                for (const link of this.trail!) link.sprite.destroy()
                this.trail = undefined
            })
        }
        const links = this.trail
        let x = this.x,
            y = this.y
        for (const link of links) {
            const dx = x - link.x,
                dy = y - link.y
            const length = Math.hypot(dx, dy)
            const sprite = link.sprite
            sprite.setVisible(length > 0 && this.visible)
            if (length) {
                sprite.setPosition(x - dx / 2, y - dy / 2).setRotation(Math.atan2(dy, dx))
                sprite.setScale(length / (sprite.width * 0.9), this.scaleY).setDepth(this.depth - 1)
            }
            x = link.x
            y = link.y
        }
        if (Math.hypot(this.x - links[0].x, this.y - links[0].y) >= 10) {
            for (let i = links.length - 1; i >= 0; i--) {
                links[i].x = i ? links[i - 1].x : this.x
                links[i].y = i ? links[i - 1].y : this.y
            }
        }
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
        const { value, crit } = this.owner.calculateDamage(this.power)
        target.takeDamage(value, this.owner, "holy", crit, true, "Aljava Celestial")
        this.destroy()
    }
}
