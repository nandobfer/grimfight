import { CombatClock } from "../systems/CombatClock"
import type { GraphicsProfile } from "../systems/Graphics/GraphicsQuality"
import { scaleParticleQuantity } from "../systems/Graphics/GraphicsQuality"
import type { GraphicsQualityConsumer } from "../systems/Graphics/GraphicsQualityController"

/** Shared, reusable burst looks. Each style owns at most one emitter per scene. */
export type ParticleBurstStyle = "blood" | "bone" | "smoke"

export interface ParticleBurstStyleConfig {
    texture: string
    config: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig
}

const smokeLifetime = { min: 300, max: 600 }

// Phaser 3.90's blood texture picks a frame before lifespan, speed and angle.
// Replay only those draws: combat uses the same Math.random stream. No sprite or emitter.
export function replaySmokeDraws(count: number, now: number, expires?: number[]) {
    for (let i = 0; i < count; i++) {
        Math.random() // frame
        const life = smokeLifetime.min + Math.random() * (smokeLifetime.max - smokeLifetime.min)
        Math.random() // speed
        Math.random() // angle
        expires?.push(now + life)
    }
}

export const smokeBurst: ParticleBurstStyleConfig = {
    texture: "blood",
    config: {
        lifespan: smokeLifetime,
        speed: { min: 20, max: 60 },
        scale: { start: 0.4, end: 0 },
        alpha: { start: 0.8, end: 0 },
        tint: 0xffffff,
        angle: { min: 0, max: 360 },
        gravityY: -20,
    },
}

export interface BurstEmitter {
    forEachAlive?(visit: (particle: Phaser.GameObjects.Particles.Particle) => void, context: object): unknown
    timeScale?: number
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
    // Legacy particles outlive the atlas clips. Only their deadlines affect later draws.
    private readonly smokeExpiries: number[] = []
    // Like Phaser's lazy emitter, start at 1x on the first smoke of either kind.
    // Only speed changes after creation apply, even when all particles have expired.
    private smokeClock?: CombatClock

    advanceSmoke(delta: number) {
        this.smokeClock?.advance(delta)
    }

    setSmokeSpeed(speed: number) {
        this.smokeClock?.setSpeed(speed)
    }

    private legacyCapacity(profile: GraphicsProfile, now: number) {
        let alive = 0
        for (const expiry of this.smokeExpiries) if (expiry > now) this.smokeExpiries[alive++] = expiry
        this.smokeExpiries.length = alive
        return profile.particles.maxAliveParticles - alive - (this.emitters.get("smoke")?.getAliveParticleCount() ?? 0)
    }

    replayTeleportBurst(baseCount: number) {
        if (this.disposed) return
        const profile = this.readProfile()
        const now = (this.smokeClock ??= new CombatClock()).nowMs
        const count = Math.min(scaleParticleQuantity(baseCount, profile), this.legacyCapacity(profile, now))
        replaySmokeDraws(count, now, this.smokeExpiries)
    }
    private readonly smokePairs = new Set<{ remaining: number; revoke: () => void }>()

    get reservedSmoke() {
        let total = 0
        for (const pair of this.smokePairs) total += pair.remaining
        return total
    }

    private availableSmoke(profile: GraphicsProfile) {
        const live = this.emitters.get("smoke")?.getAliveParticleCount() ?? 0
        return profile.particles.maxAliveParticles - live - this.reservedSmoke
    }

    /** Admit both fixed sprites before teleport, even if protection triggers between them. */
    reserveSmokePair(baseCount: number, revoke: () => void) {
        const profile = this.readProfile()
        const cost = scaleParticleQuantity(baseCount, profile)
        if (this.disposed || !cost || this.availableSmoke(profile) < cost * 2) return
        const pair = { remaining: cost * 2, revoke }
        this.smokePairs.add(pair)
        const releasePhase = () => {
            let released = false
            return () => {
                if (released) return
                released = true
                pair.remaining -= cost
                if (!pair.remaining) this.smokePairs.delete(pair)
            }
        }
        return { departure: releasePhase(), arrival: releasePhase() }
    }

    private trimSmoke(profile?: GraphicsProfile) {
        for (const pair of this.smokePairs) {
            if (profile && this.availableSmoke(profile) >= 0) break
            this.smokePairs.delete(pair)
            pair.revoke()
        }
    }

    constructor(
        private readonly createEmitter: (style: ParticleBurstStyle, maxAliveParticles: number) => BurstEmitter,
        private readonly readProfile: () => GraphicsProfile,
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
        let count = scaleParticleQuantity(baseCount, profile)
        if (style === "smoke") {
            this.smokeClock ??= new CombatClock()
            count = Math.min(count, this.legacyCapacity(profile, this.smokeClock.nowMs))
            // Protection used to fire before arrival. If necessary surrender the newest
            // pair before rendering, so protection gets its slots without a half jump.
            if (count > 0 && this.smokeExpiries.length && count > this.availableSmoke(profile)) {
                for (const pair of [...this.smokePairs].reverse()) {
                    this.smokePairs.delete(pair)
                    pair.revoke()
                    if (count <= this.availableSmoke(profile)) break
                }
            }
            count = Math.min(count, this.availableSmoke(profile))
        }
        if (count <= 0) return 0

        let emitter = this.emitters.get(style)
        if (!emitter) {
            emitter = this.createEmitter(style, profile.particles.maxAliveParticles)
            // Protection can materialize the shared emitter after a teleport and speed change.
            if (style === "smoke" && this.smokeClock) emitter.timeScale = this.smokeClock.speed
            this.emitters.set(style, emitter)
        }
        emitter.explode(count, x, y)
        return count
    }

    applyGraphicsProfile(profile: GraphicsProfile): void {
        this.trimSmoke(profile)
        for (const emitter of this.emitters.values()) emitter.maxAliveParticles = profile.particles.maxAliveParticles
    }

    /** Keep occupied slots until expiry: early recycling changes the next combat rolls. */
    hideImpacts(): void {
        for (const [style, emitter] of this.emitters) {
            if (style !== "smoke")
                emitter.forEachAlive?.((particle) => {
                    particle.alpha = 0
                }, this)
        }
    }

    dispose(): void {
        if (this.disposed) return
        this.disposed = true
        this.smokeExpiries.length = 0
        this.smokeClock = undefined
        this.trimSmoke()
        for (const emitter of this.emitters.values()) {
            try {
                emitter.destroy()
            } catch {}
        }
        this.emitters.clear()
    }
}
