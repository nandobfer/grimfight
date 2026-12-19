import { graphicsProfileOf } from "../systems/Graphics/SceneGraphics"
import { scaleParticleQuantity } from "../systems/Graphics/GraphicsQuality"
import { PARTICLE_BURST_STYLES, ParticleBurstPool, ParticleBurstStyle, replaySmokeDraws } from "./ParticleBurstPool"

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
    particleBursts?: ParticleBurstPool
    add: Phaser.GameObjects.GameObjectFactory
    time: Phaser.Time.Clock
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

    const { texture, config } = PARTICLE_BURST_STYLES[style]
    const particles = scene.add.particles(x, y, texture, { ...config, frequency: -1, emitting: false })
    particles.explode(scaleParticleQuantity(baseCount, graphicsProfileOf(scene)))
    scene.time.delayedCall(FALLBACK_EMITTER_LIFETIME_MS, () => particles.destroy())
}

export const burstBlood = (scene: BurstScene, x: number, y: number) => burstParticles(scene, "blood", x, y, BLOOD_BURST_PARTICLES)
