import { follow, signal } from "../../systems/Audio/PoisonAbilityAudio"
import type { Creature } from "../../creature/Creature"
import {
    calculateLucioPoisonBubbleTickDamage,
    LUCIO_POISON_BUBBLE_DURATION_MS,
    LUCIO_POISON_BUBBLE_TICK_RATE_MS,
} from "../../creature/classes/LucioPoisonBubble"
import { PoisonBubbleFx } from "../../fx/PoisonBubbleFx"
import { PoisonBubbleBurstFx } from "../../fx/PoisonBubbleBurstFx"
import type { Game } from "../../scenes/Game"
import { Dot } from "../StatusEffect/Dot"
import { Projectile } from "./Projectile"

const poisonBubbleTextureKey = "poison-bubble-hitbox"
const halfTexture = 8
const radius = 21

export class PoisonBubble extends Projectile {
    protected override get individualShot(){return false}
    override speed = 150
    override destroyOnWallHit = true
    protected override readonly lightUpdateEvent = "postupdate"
    readonly abilityName: string
    readonly multiplier: number
    readonly triggerOnHit: boolean
    private hasSplashed = false
    private flight?: PoisonBubbleFx

    constructor(
        scene: Game,
        x: number,
        y: number,
        owner: Creature,
        abilityName: string,
        options: { multiplier?: number; triggerOnHit?: boolean; nova?:object } = {},
    ) {
        PoisonBubble.ensureTexture(scene)
        super(scene, x, y, owner, poisonBubbleTextureKey, "poison", { flipX: false })
        this.abilityName = abilityName
        this.multiplier = options.multiplier ?? 1
        this.triggerOnHit = options.triggerOnHit ?? false
        this.audioOccurrence=options.nova??{}
        this.setAlpha(0)
        this.setScale(1)
        this.setCircle(radius)
        this.addLightEffect({ color: 0x66ff99, intensity: 1.4, radius: 126, minIntensity: 0.65, maxIntensity: 1.8, duration: 520 })
        this.lifecycle.track(() => this.flight?.destroy())
    }

    private static ensureTexture(scene: Game): void {
        if (scene.textures.exists(poisonBubbleTextureKey)) return
        const graphic = scene.add.graphics({ x: 0, y: 0 })
        graphic.fillStyle(0xffffff, 1)
        graphic.fillCircle(halfTexture, halfTexture, halfTexture)
        graphic.generateTexture(poisonBubbleTextureKey, 2 * halfTexture, 2 * halfTexture)
        graphic.destroy(true)
    }

    override fireAtAngle(angle: number, startX = this.owner.x, startY = this.owner.y): this {
        super.fireAtAngle(angle, startX, startY)
        if (!this.active || this.lifecycle.disposed) return this
        // Before Arcade's first step, body.center still reflects the construction position.
        this.flight?.destroy()
        this.flight = new PoisonBubbleFx(this, angle, radius - halfTexture)
        if(!this.triggerOnHit) this.lifecycle.track(follow(this.owner,"novaFlow",this.audioOccurrence!,this.body.center,this.flight.film))
        else if(!this.restoringFlight) signal(this.owner,"bubbleShot",this,this.owner.target??undefined,this.audioOccurrence,()=>!this.lifecycle.disposed)
        return this
    }

    override onHit(target: Creature): void {
        if (this.lifecycle.disposed || this.hasSplashed) return
        if (this.triggerOnHit && target?.active && target.defendBasicHit?.(this.owner)?.kind === "dodge") return this.destroy(true)
        if (!this.splash()) return
        if (!target?.active) return this.destroy(true)
        if (this.triggerOnHit && !this.owner.beginBasicHit(target)) return this.destroy(true)
        if (this.lifecycle.disposed) return

        if(target.health>0 && !target.isInvulnerable) signal(this.owner,"bubblePop",this.body.center,target,this.audioOccurrence)
        new Dot({
            damageType: "poison",
            duration: LUCIO_POISON_BUBBLE_DURATION_MS,
            target,
            tickDamage: calculateLucioPoisonBubbleTickDamage(this.owner.abilityPower, this.multiplier),
            tickRate: LUCIO_POISON_BUBBLE_TICK_RATE_MS,
            user: this.owner,
            abilityName: this.abilityName,
        }).start()

        if (this.triggerOnHit) {
            // The collision is the basic hit; only the later poison ticks deal damage.
            if(target.active && target.health>0 && !target.isInvulnerable) target.onBasicContact?.(this.owner)
            target.emit("basic-attack-taken", 0, this.owner)
            // Lethal retaliation can end the round and destroy this bubble synchronously.
            if (this.lifecycle.disposed) return
            this.owner.onHit(target)
        }
        this.destroy(true)
    }

    override onHitWall(): void {
        if (!this.splash()) return
        signal(this.owner,"bubblePop",this.body.center,undefined,this.audioOccurrence)
        this.setVelocity(0)
        this.destroy(true)
    }

    private splash(): boolean {
        if (this.lifecycle.disposed || this.hasSplashed) return false
        this.hasSplashed = true
        const { x, y } = this.body.center
        new PoisonBubbleBurstFx(this.scene, x, y)
        return true
    }
}
