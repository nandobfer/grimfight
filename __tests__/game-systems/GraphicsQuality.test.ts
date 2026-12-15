import { describe, expect, it } from "vitest"
import {
    DEFAULT_GRAPHICS_PRESET,
    GRAPHICS_PRESET_STORAGE_KEY,
    GRAPHICS_PRESETS,
    GRAPHICS_PROFILES,
    GraphicsProfile,
    isGraphicsPreset,
    loadGraphicsPreset,
    resolveGraphicsProfile,
    saveGraphicsPreset,
    scaleParticleQuantity,
} from "../../src/game/systems/Graphics/GraphicsQuality"
import { RUN_STORAGE_KEYS, setRunStorageWritesSuspended } from "../../src/game/tools/RunStorage"

class MemoryStorage {
    readonly map = new Map<string, string>()
    getItem(key: string) {
        return this.map.get(key) ?? null
    }
    setItem(key: string, value: string) {
        this.map.set(key, value)
    }
    removeItem(key: string) {
        this.map.delete(key)
    }
}

const [low, normal, high] = (["low", "normal", "high"] as const).map((preset) => GRAPHICS_PROFILES[preset])

/** Numeric budgets where more means more graphics work. */
const workBudgets: Array<[string, (profile: GraphicsProfile) => number]> = [
    ["maxDynamicLights", (p) => p.lights.maxDynamicLights],
    ["particles.quantityScale", (p) => p.particles.quantityScale],
    ["particles.maxAliveParticles", (p) => p.particles.maxAliveParticles],
    ["dranho.beamStrands", (p) => p.dranho.beamStrands],
    ["dranho.beamLayers", (p) => p.dranho.beamLayers],
    ["dranho.pathSteps", (p) => p.dranho.pathSteps],
    ["dranho.orbitMotes", (p) => p.dranho.orbitMotes],
    ["dranho.allyFlowSources", (p) => p.dranho.allyFlowSources],
    ["dranho.allyFlowParticles", (p) => p.dranho.allyFlowParticles],
]

const bossAuraCost = { off: 0, static: 1, pulse: 2 } as const
const torchCost = { static: 0, stepped: 1, tween: 2 } as const

describe("graphics quality presets", () => {
    it("exposes three presets with a valid default", () => {
        expect(GRAPHICS_PRESETS).toHaveLength(3)
        expect(isGraphicsPreset(DEFAULT_GRAPHICS_PRESET)).toBe(true)
    })

    it.each(workBudgets)("%s never grows from Alto to Normal to Econômico", (_name, read) => {
        expect(read(low)).toBeLessThanOrEqual(read(normal))
        expect(read(normal)).toBeLessThanOrEqual(read(high))
        expect(read(low)).toBeLessThan(read(high))
    })

    it("the decorative redraw interval of Dranho only gets longer in cheaper presets", () => {
        expect(low.dranho.decorIntervalMs).toBeGreaterThanOrEqual(normal.dranho.decorIntervalMs)
        expect(normal.dranho.decorIntervalMs).toBeGreaterThanOrEqual(high.dranho.decorIntervalMs)
    })

    it("glow, aura and torch flicker are cheaper or equal in cheaper presets", () => {
        const flags = (p: GraphicsProfile) => [Number(p.glow.idleNpcGlow), Number(p.glow.flashGlow), Number(p.lights.animateDynamicLights)]
        flags(low).forEach((value, index) => expect(value).toBeLessThanOrEqual(flags(normal)[index]))
        flags(normal).forEach((value, index) => expect(value).toBeLessThanOrEqual(flags(high)[index]))
        expect(bossAuraCost[low.glow.bossAura]).toBeLessThanOrEqual(bossAuraCost[normal.glow.bossAura])
        expect(bossAuraCost[normal.glow.bossAura]).toBeLessThanOrEqual(bossAuraCost[high.glow.bossAura])
        expect(torchCost[low.lights.torchFlicker]).toBeLessThanOrEqual(torchCost[normal.lights.torchFlicker])
        expect(torchCost[normal.lights.torchFlicker]).toBeLessThanOrEqual(torchCost[high.lights.torchFlicker])
    })

    it("keeps the Dranho beam itself in every preset (combat signal)", () => {
        for (const preset of GRAPHICS_PRESETS) {
            expect(GRAPHICS_PROFILES[preset].dranho.beamStrands).toBeGreaterThanOrEqual(1)
            expect(GRAPHICS_PROFILES[preset].dranho.beamLayers).toBeGreaterThanOrEqual(1)
        }
    })

    it("WebGL keeps the preset profile untouched", () => {
        for (const preset of GRAPHICS_PRESETS) {
            expect(resolveGraphicsProfile(preset, { webgl: true })).toEqual(GRAPHICS_PROFILES[preset])
        }
    })

    it("Canvas turns off lights and post FX whatever the preset, keeping particles and Dranho detail", () => {
        for (const preset of GRAPHICS_PRESETS) {
            const profile = resolveGraphicsProfile(preset, { webgl: false })
            expect(profile.lights.maxDynamicLights).toBe(0)
            expect(profile.lights.animateDynamicLights).toBe(false)
            expect(profile.lights.torchFlicker).toBe("static")
            expect(profile.glow).toEqual({ bossAura: "off", idleNpcGlow: false, hoverGlow: false, flashGlow: false })
            expect(profile.particles).toEqual(GRAPHICS_PROFILES[preset].particles)
            expect(profile.dranho).toEqual(GRAPHICS_PROFILES[preset].dranho)
            // the shared profile objects are never mutated
            expect(GRAPHICS_PROFILES[preset]).not.toBe(profile)
        }
    })

    it("particle bursts are scaled by the profile but never drop to zero", () => {
        for (const preset of GRAPHICS_PRESETS) {
            const profile = GRAPHICS_PROFILES[preset]
            expect(scaleParticleQuantity(1, profile)).toBeGreaterThanOrEqual(1)
            expect(scaleParticleQuantity(10, profile)).toBeLessThanOrEqual(10)
        }
        expect(scaleParticleQuantity(10, low)).toBeLessThanOrEqual(scaleParticleQuantity(10, high))
        expect(scaleParticleQuantity(0, high)).toBe(0)
    })
})

describe("graphics preset persistence", () => {
    it("round-trips every preset", () => {
        const storage = new MemoryStorage()
        for (const preset of GRAPHICS_PRESETS) {
            expect(saveGraphicsPreset(preset, storage)).toBe(true)
            expect(loadGraphicsPreset(storage)).toBe(preset)
        }
    })

    it("falls back to the default for a missing, invalid or unreadable value", () => {
        const storage = new MemoryStorage()
        expect(loadGraphicsPreset(storage)).toBe(DEFAULT_GRAPHICS_PRESET)
        storage.setItem(GRAPHICS_PRESET_STORAGE_KEY, "ultra")
        expect(loadGraphicsPreset(storage)).toBe(DEFAULT_GRAPHICS_PRESET)
        const broken = {
            getItem: () => {
                throw new Error("denied")
            },
        }
        expect(loadGraphicsPreset(broken)).toBe(DEFAULT_GRAPHICS_PRESET)
    })

    it("is not a run key: a new run does not clear it and the soak does not suspend it", () => {
        expect((RUN_STORAGE_KEYS as readonly string[]).includes(GRAPHICS_PRESET_STORAGE_KEY)).toBe(false)

        const storage = new MemoryStorage()
        setRunStorageWritesSuspended(true)
        try {
            expect(saveGraphicsPreset("low", storage)).toBe(true)
        } finally {
            setRunStorageWritesSuspended(false)
        }
        expect(loadGraphicsPreset(storage)).toBe("low")
    })
})
