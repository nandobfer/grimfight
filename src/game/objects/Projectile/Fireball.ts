// src/objects/Arrow.ts
import { Creature } from "../../creature/Creature"
import { FIRE_SEQUENCES, fireFirstFrame, fireFrameNames, fireSpriteScale } from "../../fx/FireTextures"
import { Game } from "../../scenes/Game"
import { Projectile } from "./Projectile"

const FIREBALL = FIRE_SEQUENCES.fireball

export class Fireball extends Projectile {
    speed = 400
    destroyOnWallHit: boolean = true

    constructor(scene: Game, x: number, y: number, owner: Creature) {
        super(scene, x, y, owner, FIREBALL.key, "fire", { frame: fireFirstFrame(FIREBALL) })
        // the atlas is downscaled: compensate so the apparent size stays the original one
        const scale = fireSpriteScale(FIREBALL)
        this.setScale(scale.x, scale.y)
        this.toggleFlipY()
        this.toggleFlipX()
        // this.setCircle(this.width / 9)
        this.setSize(this.width * 0.07, this.height * 0.07) // Adjust size as needed
        // this.setOffset(this.width * 0.025, this.height * 0.25) // Center the hitbox

        if (!this.scene.anims.exists(FIREBALL.animationKey)) {
            this.scene.anims.create({
                key: FIREBALL.animationKey,
                frames: fireFrameNames(FIREBALL).map((frame) => ({ key: FIREBALL.key, frame })),
                frameRate: FIREBALL.frameRate,
                repeat: FIREBALL.repeat,
            })
        }

        this.setTint(0xffff00)
        this.addLightEffect({ color: 0xff6600, radius: 150, intensity: 1, minRadius: 80, maxRadius: 120, minIntensity: 3, maxIntensity: 4, duration: 300 })

        this.play(FIREBALL.animationKey)
    }

    override onHit(target: Creature) {
        if (!target) {
            this.destroy()
            return
        }

        super.onHit(target)
    }
}
