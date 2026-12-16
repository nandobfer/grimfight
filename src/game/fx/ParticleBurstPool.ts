import type { GraphicsProfile } from "../systems/Graphics/GraphicsQuality"
import { scaleParticleQuantity } from "../systems/Graphics/GraphicsQuality"
import type { GraphicsQualityConsumer } from "../systems/Graphics/GraphicsQualityController"

/** Shared, reusable burst looks. Each style owns at most one emitter per scene. */
export type ParticleBurstStyle = "blood" | "bone" | "smoke"

export interface ParticleBurstStyleConfig {
    texture: string
    config: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig
}

export const PARTICLE_BURST_STYLES: Record<ParticleBurstStyle, ParticleBurstStyleConfig> = {
    blood: {
        texture: "blood",
        config: { lifespan: 600, speed: { min: 30, max: 80 }, scale: { start: 0.15, end: 0 } },
    },
    bone: {
        texture: "blood",
        config: { lifespan: 600, speed: { min: 30, max: 80 }, scale: { start: 0.15, end: 0 }, tint: 0xfff },
    },
    smoke: {
        texture: "blood",
        config: {
            lifespan: { min: 300, max: 600 },
            speed: { min: 20, max: 60 },
            scale: { start: 0.4, end: 0 },
            alpha: { start: 0.8, end: 0 },
            tint: 0xffffff,
            angle: { min: 0, max: 360 },
            gravityY: -20,
        },
    },
}

export interface BurstEmitter {
    explode(count: number, x: number, y: number): unknown
    maxAliveParticles: number
    getAliveParticleCount(): number
    destroy(): void
}

/**
 * Pool of shared particle emitters for frequent bursts (hits, teleports, untargetable puffs).
 * One emitter per style, created on first use and reused for every burst; the count of a
 * burst follows the profile (never zero) and alive particles are capped, so repeated fights
 * cannot make the particle set grow without bound.
 */
export class ParticleBurstPool implements GraphicsQualityConsumer {
    private readonly emitters = new Map<ParticleBurstStyle, BurstEmitter>()
    private disposed = false

    constructor(
        private readonly createEmitter: (style: ParticleBurstStyle, maxAliveParticles: number) => BurstEmitter,
        private readonly readProfile: () => GraphicsProfile
    ) {}

    get emitterCount(): number {
        return this.emitters.size
    }

    get aliveParticles(): number {
        let alive = 0
        for (const emitter of this.emitters.values()) alive += emitter.getAliveParticleCount()
        return alive
    }

    /** Emits a burst scaled by the profile; returns how many particles were requested. */
    burst(style: ParticleBurstStyle, x: number, y: number, baseCount: number): number {
        if (this.disposed) return 0
        const profile = this.readProfile()
        const count = scaleParticleQuantity(baseCount, profile)
        if (count <= 0) return 0

        let emitter = this.emitters.get(style)
        if (!emitter) {
            emitter = this.createEmitter(style, profile.particles.maxAliveParticles)
            this.emitters.set(style, emitter)
        }
        emitter.explode(count, x, y)
        return count
    }

    applyGraphicsProfile(profile: GraphicsProfile): void {
        for (const emitter of this.emitters.values()) emitter.maxAliveParticles = profile.particles.maxAliveParticles
    }

    dispose(): void {
        if (this.disposed) return
        this.disposed = true
        for (const emitter of this.emitters.values()) {
            try {
                emitter.destroy()
            } catch {}
        }
        this.emitters.clear()
    }
}
