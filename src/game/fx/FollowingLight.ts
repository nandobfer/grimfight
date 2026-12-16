import type { LightParams } from "./FxSprite"
import { acquireDynamicLight, releaseDynamicLight, shouldAnimateDynamicLights } from "../systems/Graphics/SceneGraphics"

interface FollowingLightOwner {
    x: number
    y: number
    active: boolean
    scene: Phaser.Scene
    once(event: "destroy", handler: () => void): unknown
}

/**
 * Signature light that follows a long-lived game object (a character) within the scene's
 * dynamic light budget. `refresh()` re-acquires it after a graphics preset switch; the light,
 * its tween and its update listener are released together and when the owner is destroyed.
 */
export class FollowingLight {
    private light?: Phaser.GameObjects.Light
    private tween?: Phaser.Tweens.Tween
    private following = false
    private disposed = false
    /** Captured once: the owner drops its scene reference while being destroyed. */
    private readonly scene: Phaser.Scene

    private readonly follow = () => {
        if (this.light && this.owner.active) this.light.setPosition(this.owner.x, this.owner.y)
    }

    constructor(
        private readonly owner: FollowingLightOwner,
        private readonly params: LightParams
    ) {
        this.scene = owner.scene
        owner.once("destroy", () => this.dispose())
        this.attach()
    }

    get isLit(): boolean {
        return Boolean(this.light)
    }

    refresh(): void {
        if (this.disposed) return
        this.detach()
        this.attach()
    }

    private attach(): void {
        const scene = this.scene
        if (!scene) return
        const { params } = this
        // Taken back by a preset switch (already removed): drop tween and listener too.
        const light = acquireDynamicLight(scene, this.owner.x, this.owner.y, params.radius, params.color, params.intensity, () => {
            if (this.light === light) this.detach()
        })
        if (!light) return
        this.light = light

        if (shouldAnimateDynamicLights(scene)) {
            this.tween = scene.tweens.add({
                targets: light,
                radius: { from: params.minRadius ?? params.radius, to: params.maxRadius ?? params.radius },
                intensity: { from: params.minIntensity ?? params.intensity, to: params.maxIntensity ?? params.intensity },
                duration: params.duration ?? 1000,
                yoyo: params.yoyo ?? true,
                repeat: params.repeat ?? -1,
                ease: "Sine.easeInOut",
            })
        }

        scene.events.on("update", this.follow)
        this.following = true
    }

    private detach(): void {
        const scene = this.scene
        if (this.following) {
            scene?.events.off("update", this.follow)
            this.following = false
        }
        if (this.tween) {
            this.tween.stop()
            scene?.tweens.remove(this.tween)
            this.tween = undefined
        }
        if (this.light) {
            releaseDynamicLight(scene, this.light)
            this.light = undefined
        }
    }

    dispose(): void {
        if (this.disposed) return
        this.detach()
        this.disposed = true
    }
}
