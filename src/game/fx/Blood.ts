import { graphicsProfileOf } from "../systems/Graphics/SceneGraphics"
import { scaleParticleQuantity } from "../systems/Graphics/GraphicsQuality"
import { smokeBurst, ParticleBurstPool, ParticleBurstStyle, replaySmokeDraws, type ParticleBurstStyleConfig } from "./ParticleBurstPool"
import { physicalImpactVisuals } from "./visual/EffectVisualRegistry"

export const BLOOD_BURST_PARTICLES = 10
export const BONE_BURST_PARTICLES = 3
export const SMOKE_BURST_PARTICLES = 15
/** Fallback emitter lifetime when the scene has no shared pool. */
const FALLBACK_EMITTER_LIFETIME_MS = 600

/** Preserve the old combat draw order independently of atlas admission and playback. */
export function replayTeleportSmoke(scene: BurstScene) {
    if (scene.particleBursts instanceof ParticleBurstPool) scene.particleBursts.replayTeleportBurst(SMOKE_BURST_PARTICLES)
    else replaySmokeDraws(scaleParticleQuantity(SMOKE_BURST_PARTICLES, graphicsProfileOf(scene)), 0)
}

interface BurstScene {
    textures: Phaser.Textures.TextureManager
    particleBursts?: ParticleBurstPool
    add: Phaser.GameObjects.GameObjectFactory
    time: Phaser.Time.Clock
}

function burstStyle(scene: BurstScene, style: ParticleBurstStyle): ParticleBurstStyleConfig {
    const visual = physicalImpactVisuals[style]
    const { names, meta } = visual.atlas(scene.textures)
    // Keep random frame selection on the emitter; it precedes the speed and angle rolls.
    if (names.length < 2) throw Error(`Missing particle variants: ${visual.id}`)
    return {
        texture: visual.textureKey,
        config: {
            frame: names,
            ...(style === "smoke"
                ? smokeBurst
                : {
                      lifespan: 600,
                      speed: { min: 30, max: 80 },
                      emitCallback(particle: Phaser.GameObjects.Particles.Particle) {
                          particle.rotation = Math.atan2(particle.velocityY, particle.velocityX)
                          particle.angle = (particle.rotation * 180) / Math.PI
                      },
                  }),
            scale: { start: 1 / meta.resolution, end: 0 },
        },
    }
}

export function createBurstEmitter(scene: BurstScene, style: ParticleBurstStyle, x: number, y: number, maxAliveParticles = 0) {
    const { texture, config } = burstStyle(scene, style)
    const emitter = scene.add.particles(x, y, texture, { ...config, frequency: -1, emitting: false, maxAliveParticles })
    // Above creature rows, below the damage text.
    if (style !== "smoke") emitter.setDepth(100)
    return emitter
}

/**
 * Frequent particle burst through the scene's shared pool (one reusable emitter per style).
 * Scenes without the pool (other scenes, tests) fall back to a short-lived emitter.
 */
export const burstParticles = (scene: BurstScene, style: ParticleBurstStyle, x: number, y: number, baseCount: number) => {
    if (scene.particleBursts instanceof ParticleBurstPool) {
        scene.particleBursts.burst(style, x, y, baseCount)
        return
    }

    const particles = createBurstEmitter(scene, style, x, y)
    particles.explode(scaleParticleQuantity(baseCount, graphicsProfileOf(scene)))
    const timer = scene.time.delayedCall(FALLBACK_EMITTER_LIFETIME_MS, () => particles.destroy())
    particles.once("destroy", () => timer.remove())
}

export const burstBlood = (scene: BurstScene, x: number, y: number) => burstParticles(scene, "blood", x, y, BLOOD_BURST_PARTICLES)
