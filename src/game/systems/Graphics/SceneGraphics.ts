/**
 * Single entry point for FX/projectile dynamic lights and for reading the active graphics
 * profile from any game object. Scenes without a quality controller (tests, other scenes)
 * keep the unlimited behaviour of the High preset.
 */

import { GRAPHICS_PROFILES, GraphicsProfile } from "./GraphicsQuality"
import { GraphicsQualityController } from "./GraphicsQualityController"

type LightLike = Phaser.GameObjects.Light
export interface VisualEmitter {
    signature?(owner: Phaser.GameObjects.Sprite, params?: import("../../fx/FxSprite").LightParams): void
    emitLight(sprite: Phaser.GameObjects.Sprite, params: import("../../fx/FxSprite").LightParams, elapsed?: number): void
    emissionOf(sprite: Phaser.GameObjects.Sprite): {params: import("../../fx/FxSprite").LightParams; elapsed: number} | undefined
}
export function delegateLight(sprite: Phaser.GameObjects.Sprite, params: import("../../fx/FxSprite").LightParams) {
    if (!sprite.scene || !("visualEmitter" in sprite.scene)) return false
    const controller = (sprite.scene as GraphicsAwareScene).visualEmitter
    if (!controller) return false
    controller.emitLight(sprite, params)
    return true
}

export interface GraphicsAwareScene {
    visualEmitter?: VisualEmitter
    graphicsQuality?: GraphicsQualityController<LightLike>
    lights?: {
        addLight(x: number, y: number, radius: number, color: number, intensity: number): LightLike
        removeLight(light: LightLike): unknown
    } | null
}

const asGraphicsScene = (scene: unknown): GraphicsAwareScene | undefined => (scene ? (scene as GraphicsAwareScene) : undefined)

/** The scene's quality controller, only when it really is one (stubs and other scenes have none). */
export function graphicsQualityOf(scene: unknown): GraphicsQualityController<LightLike> | undefined {
    const quality = asGraphicsScene(scene)?.graphicsQuality
    return quality instanceof GraphicsQualityController ? quality : undefined
}

export function graphicsProfileOf(scene: unknown): GraphicsProfile {
    return graphicsQualityOf(scene)?.profile ?? GRAPHICS_PROFILES.high
}

/**
 * A dynamic light within the scene budget, or undefined (the effect then runs unlit).
 * `onRevoked` is called if a preset switch takes the light back while the owner is alive:
 * the light is already removed then, and the owner must stop its tween/listener and forget it.
 */
export function acquireDynamicLight(
    scene: unknown,
    x: number,
    y: number,
    radius: number,
    color: number,
    intensity: number,
    onRevoked?: () => void,
): LightLike | undefined {
    const target = asGraphicsScene(scene)
    if (!target) return undefined
    const quality = graphicsQualityOf(scene)
    if (quality) return quality.lightBudget.acquire(x, y, radius, color, intensity, onRevoked)
    return target.lights?.addLight(x, y, radius, color, intensity)
}

/** Idempotent release of a light obtained from acquireDynamicLight. */
export function releaseDynamicLight(scene: unknown, light: LightLike | undefined | null): void {
    if (!light) return
    const target = asGraphicsScene(scene)
    if (!target) return
    const budget = graphicsQualityOf(scene)?.lightBudget
    if (budget?.owns(light)) {
        budget.release(light)
        return
    }
    // Lights trimmed by a preset switch were already removed; removing again is harmless.
    target.lights?.removeLight(light)
}

export function shouldAnimateDynamicLights(scene: unknown): boolean {
    return graphicsProfileOf(scene).lights.animateDynamicLights
}
