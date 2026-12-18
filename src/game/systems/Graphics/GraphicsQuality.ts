/**
 * Graphics quality presets. Pure module (no Phaser): every visual budget the game reads
 * lives here, so a preset only ever changes how things look, never gameplay values
 * (damage, range, cadence, duration).
 */

import type { StorageLike } from "../../tools/RunStorage"

export const GRAPHICS_PRESETS = ["low", "normal", "high"] as const

export type GraphicsPreset = (typeof GRAPHICS_PRESETS)[number]

export const GRAPHICS_PRESET_LABELS: Record<GraphicsPreset, string> = {
    low: "Econômico",
    normal: "Normal",
    high: "Alto",
}

export const DEFAULT_GRAPHICS_PRESET: GraphicsPreset = "normal"

/** Own key, outside the run keys: a new run never clears it and the soak never suspends it. */
export const GRAPHICS_PRESET_STORAGE_KEY = "graphics-preset"

export type TorchFlicker = "tween" | "stepped" | "static"
export type BossAuraMode = "pulse" | "static" | "off"

export interface GraphicsProfile {
    arena: { speed: number; motes: number }
    lights: {
        /** Concurrent dynamic lights for FX and projectiles (the fixed arena torches are not counted). */
        maxDynamicLights: number
        /** Whether dynamic lights get their radius/intensity tween. */
        animateDynamicLights: boolean
        torchFlicker: TorchFlicker
        /** Interval of the shared torch timer in `stepped` mode. */
        torchStepMs: number
    }
    glow: {
        bossAura: BossAuraMode
        /** Resting glow of the tavern and shopkeeper after an interaction. */
        idleNpcGlow: boolean
        /** Glow while hovering a character (attached only while visible). */
        hoverGlow: boolean
        /** Glow flash of `glowTemporarily`; when off a tint flash keeps the signal. */
        flashGlow: boolean
    }
    particles: {
        /** Multiplier of the particle count of each burst (always at least one particle). */
        quantityScale: number
        /** Cap of alive particles of the shared burst emitter. */
        maxAliveParticles: number
    }
    dranho: {
        beamStrands: number
        /** 1 = core only, 2 = core + glow, 3 = core + glow + outer haze. */
        beamLayers: number
        pathSteps: number
        orbitMotes: number
        allyFlowSources: number
        allyFlowParticles: number
        /** Minimum time between two redraws of the decorative layer (0 = every frame). */
        decorIntervalMs: number
    }
}

export const GRAPHICS_PROFILES: Record<GraphicsPreset, GraphicsProfile> = {
    high: {
        lights: { maxDynamicLights: Number.POSITIVE_INFINITY, animateDynamicLights: true, torchFlicker: "tween", torchStepMs: 0 },
        glow: { bossAura: "pulse", idleNpcGlow: true, hoverGlow: true, flashGlow: true },
        arena: { speed: 1, motes: 4 },
        particles: { quantityScale: 1, maxAliveParticles: 400 },
        dranho: { beamStrands: 5, beamLayers: 3, pathSteps: 10, orbitMotes: 7, allyFlowSources: 5, allyFlowParticles: 3, decorIntervalMs: 0 },
    },
    normal: {
        lights: { maxDynamicLights: 6, animateDynamicLights: true, torchFlicker: "stepped", torchStepMs: 120 },
        glow: { bossAura: "static", idleNpcGlow: true, hoverGlow: true, flashGlow: true },
        arena: { speed: 0.7, motes: 2 },
        particles: { quantityScale: 0.6, maxAliveParticles: 200 },
        dranho: { beamStrands: 3, beamLayers: 2, pathSteps: 8, orbitMotes: 4, allyFlowSources: 3, allyFlowParticles: 2, decorIntervalMs: 33 },
    },
    low: {
        lights: { maxDynamicLights: 0, animateDynamicLights: false, torchFlicker: "static", torchStepMs: 0 },
        glow: { bossAura: "off", idleNpcGlow: false, hoverGlow: true, flashGlow: false },
        arena: { speed: 0, motes: 0 },
        particles: { quantityScale: 0.3, maxAliveParticles: 80 },
        dranho: { beamStrands: 1, beamLayers: 2, pathSteps: 6, orbitMotes: 0, allyFlowSources: 0, allyFlowParticles: 0, decorIntervalMs: 66 },
    },
}

export interface GraphicsCapabilities {
    /** WebGL renderer. Canvas draws neither lights nor post FX. */
    webgl: boolean
}

export function isGraphicsPreset(value: unknown): value is GraphicsPreset {
    return typeof value === "string" && (GRAPHICS_PRESETS as readonly string[]).includes(value)
}

/**
 * Effective profile for the running renderer. Canvas ignores lights and post FX, so they are
 * turned off there instead of keeping lights, tweens and glow objects that draw nothing.
 */
export function resolveGraphicsProfile(preset: GraphicsPreset, capabilities: GraphicsCapabilities): GraphicsProfile {
    const base = GRAPHICS_PROFILES[preset]
    if (capabilities.webgl) return base

    return {
        lights: { ...base.lights, maxDynamicLights: 0, animateDynamicLights: false, torchFlicker: "static" },
        glow: { bossAura: "off", idleNpcGlow: false, hoverGlow: false, flashGlow: false },
        arena: { ...base.arena },
        particles: { ...base.particles },
        dranho: { ...base.dranho },
    }
}

/** Particle count of one burst under the profile; never zero so impacts stay visible. */
export function scaleParticleQuantity(base: number, profile: GraphicsProfile): number {
    if (!Number.isFinite(base) || base <= 0) return 0
    return Math.max(1, Math.round(base * profile.particles.quantityScale))
}

export function loadGraphicsPreset(storage: Pick<StorageLike, "getItem"> | undefined = safeLocalStorage()): GraphicsPreset {
    try {
        const value = storage?.getItem(GRAPHICS_PRESET_STORAGE_KEY)
        return isGraphicsPreset(value) ? value : DEFAULT_GRAPHICS_PRESET
    } catch {
        return DEFAULT_GRAPHICS_PRESET
    }
}

export function saveGraphicsPreset(preset: GraphicsPreset, storage: Pick<StorageLike, "setItem"> | undefined = safeLocalStorage()): boolean {
    if (!isGraphicsPreset(preset)) return false
    try {
        storage?.setItem(GRAPHICS_PRESET_STORAGE_KEY, preset)
        return Boolean(storage)
    } catch {
        return false
    }
}

function safeLocalStorage(): StorageLike | undefined {
    try {
        return typeof localStorage === "undefined" ? undefined : localStorage
    } catch {
        return undefined
    }
}
