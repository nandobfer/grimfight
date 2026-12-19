import type { Projectile } from "../objects/Projectile/Projectile"
import { scaleParticleQuantity } from "../systems/Graphics/GraphicsQuality"
import { poisonVisuals } from "./visual/EffectVisualRegistry"

const spacing = 15
const tau = 2 * Math.PI

/** Only the projectile owns physics. Each bead stays at its sampled world position. */
export class PoisonBubbleFx {
    private readonly film: Phaser.GameObjects.Sprite
    private readonly beads: { sprite: Phaser.GameObjects.Sprite; scale: number; key: string }[] = []
    private readonly capacity: number
    private previousX: number
    private previousY: number
    private distance = 0
    private sequence = 0
    private readonly scene

    constructor(
        private readonly shot: Projectile,
        angle: number,
        offset: number,
    ) {
        const scene = shot.scene
        this.scene = scene
        const visual = poisonVisuals.bubble
        this.previousX = shot.x + offset
        this.previousY = shot.y + offset
        const film = (this.film = scene.add.sprite(this.previousX, this.previousY, visual.textureKey, visual.firstFrame))
        const key = visual.createAnimation(film)
        const count = scene.anims.get(key).frames.length
        // Five cycles per turn separate neighboring rays of the twelve-shot Nova.
        const phase = Math.round((angle / tau) * count * 5)
        this.sequence = ((phase % count) + count) % count
        film.setDepth(shot.depth + 1).setRotation(angle)
        film.play({ key, startFrame: this.sequence })
        const { clips } = scene.textures.get(poisonVisuals.trail.textureKey).customData as { clips: { play: { duration: number } } }
        const duration = clips.play.duration
        this.capacity = Math.ceil((shot.speed * duration) / 1000 / spacing)
        scene.events.on("postupdate", this.sync)
    }

    private readonly sync = () => {
        const { body, light } = this.shot
        const { x, y } = body.center
        this.film.setPosition(x, y)
        light?.setPosition(x, y)
        const profile = this.scene.graphicsQuality?.profile
        const limit = profile ? scaleParticleQuantity(this.capacity, profile) : this.capacity
        while (this.beads.length > limit) this.beads.pop()?.sprite.destroy()
        for (const bead of this.beads) if (bead?.sprite.visible && !bead.sprite.anims.isPlaying) bead.sprite.setVisible(false)
        if (body.velocity.x || body.velocity.y) this.film.setRotation(Math.atan2(body.velocity.y, body.velocity.x))
        const dx = x - this.previousX,
            dy = y - this.previousY
        const length = Math.hypot(dx, dy)
        if (!length) return
        const step = (spacing * this.capacity) / limit
        // Skip excess samples after a large jump and never draw a chord across a turn.
        this.distance = (this.distance % step) + length
        const count = Math.min(limit, Math.floor(this.distance / step))
        this.distance %= step
        for (let i = count - 1; i >= 0; i--) {
            const fraction = (this.distance + i * step) / length
            this.deposit(x - dx * fraction, y - dy * fraction, limit)
        }
        this.previousX = x
        this.previousY = y
    }

    private deposit(x: number, y: number, limit: number) {
        const index = this.sequence++ % limit
        let bead = this.beads[index]
        if (!bead) {
            const v = poisonVisuals.trail
            const sprite = this.scene.add.sprite(x, y, v.textureKey, v.firstFrame)
            const key = v.createAnimation(sprite)
            sprite.setDepth(this.shot.depth - 1)
            bead = this.beads[index] = { sprite, key, scale: sprite.scaleX }
        }
        const variation = Math.sin(this.sequence * 2.4)
        bead.sprite
            .setPosition(x, y)
            .setVisible(true)
            .setRotation(this.film.rotation + variation * 0.35)
        bead.sprite.setScale(bead.scale * (0.85 + 0.15 * variation))
        bead.sprite.play(bead.key)
    }

    destroy() {
        this.scene.events.off("postupdate", this.sync)
        this.film.destroy()
        for (const bead of this.beads) bead?.sprite.destroy()
    }
}
