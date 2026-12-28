import { Creature } from "../../creature/Creature"
import { Game } from "../../scenes/Game"
import { snowVisuals } from "../../fx/visual/EffectVisualRegistry"
import { Projectile } from "./Projectile"

const snowballTextureKey = "snowball-projectile-hitbox"

export class Snowball extends Projectile {
    protected override launchSound(){ return "snowThrow" as const }
    protected override contactSound(){ return "snowHit" as const }
    override speed = 260
    override destroyOnWallHit = true

    private readonly ball: Phaser.GameObjects.Sprite

    private readonly updateVisual = () => {
        if (!this.active || !this.ball.active) return
        const { x, y } = this.body.velocity
        this.ball.setPosition(this.x, this.y)
        if (x || y) this.ball.setRotation(Math.atan2(y, x))
    }

    constructor(scene: Game, x: number, y: number, owner: Creature) {
        Snowball.ensureTexture(scene)
        super(scene, x, y, owner, snowballTextureKey, "cold")

        this.setAlpha(0)
        this.setScale(1)
        this.setCircle(6)
        this.addLightEffect({ color: 0xaeefff, intensity: 2.5, radius: 36, minIntensity: 1.2, maxIntensity: 3.5, duration: 500 })

        const visual = snowVisuals.snowball
        this.ball = scene.add.sprite(x, y, visual.textureKey, visual.firstFrame)
        this.ball.setVisible(false).setDepth(this.depth + 1).setPipeline("Light2D")
        this.ball.play(visual.createAnimation(this.ball))
        // Arcade commits the body's displacement after update. Only the material spins.
        scene.events.on("postupdate", this.updateVisual)
        this.lifecycle.track(() => {
            scene.events.off("postupdate", this.updateVisual)
            this.ball.destroy()
        })
    }

    override fireAtAngle(angle: number, startX?: number, startY?: number): this {
        super.fireAtAngle(angle, startX, startY)
        if (this.active) {
            this.ball.setVisible(true)
            this.updateVisual()
        }
        return this
    }

    private static ensureTexture(scene: Game): void {
        if (scene.textures.exists(snowballTextureKey)) return

        const graphic = scene.add.graphics({ x: 0, y: 0 })
        graphic.fillStyle(0xffffff, 1)
        graphic.fillCircle(8, 8, 8)
        graphic.generateTexture(snowballTextureKey, 16, 16)
        graphic.destroy(true)
    }
}
