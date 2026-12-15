// src/objects/Arrow.ts
import { Creature } from "../../creature/Creature"
import { Game } from "../../scenes/Game"
import { Projectile } from "./Projectile"

export class Fireball extends Projectile {
    speed = 400
    destroyOnWallHit: boolean = true

    constructor(scene: Game, x: number, y: number, owner: Creature) {
        super(scene, x, y, owner, "fireball0", "fire")
        this.setScale(0.075, 0.075)
        this.toggleFlipY()
        this.toggleFlipX()
        // this.setCircle(this.width / 9)
        this.setSize(this.width * 0.07, this.height * 0.07) // Adjust size as needed
        // this.setOffset(this.width * 0.025, this.height * 0.25) // Center the hitbox

        if (!this.scene.anims.exists("fireball")) {
            const frames = []

            for (let i = 0; i <= 40; i++) {
                frames.push({
                    key: `fireball${i}`,
                    frame: undefined,
                })
            }

            this.scene.anims.create({
                key: "fireball",
                frames: frames,
                frameRate: 30,
                repeat: -1,
            })
        }

        this.setTint(0xffff00)
        this.addLightEffect({ color: 0xff6600, radius: 150, intensity: 1, minRadius: 80, maxRadius: 120, minIntensity: 3, maxIntensity: 4, duration: 300 })

        this.play("fireball")
    }

    override onHit(target: Creature) {
        if (!target) {
            this.destroy()
            return
        }

        super.onHit(target)
    }
}
