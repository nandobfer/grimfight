import { dungeons } from "./DungeonThemeRegistry"
import type { LightParams } from "../../../fx/FxSprite"
import type { GraphicsProfile } from "../../Graphics/GraphicsQuality"
export function lightingProfile(profile: GraphicsProfile, max: number, theme = "dark-dungeon") {
    const cap = profile.lights.maxDynamicLights
    const colors = dungeons[theme as keyof typeof dungeons] ?? dungeons["dark-dungeon"]
    return { count: Math.min(cap, max), step: Number.isFinite(cap) ? 4 : 2, ambient: cap && max ? colors.ambient : colors.fallback }
}
export function emission(p: LightParams, elapsed: number) {
    const t = elapsed / Math.max(1, p.duration ?? 300),
        wave = 1 - Math.abs(1 - (t % 2))
    const f = p.repeat === 0 && t >= 2 ? 0 : wave * wave
    const mix = (v: number, a = v, b = v) => a + (b - a) * f
    return { radius: mix(p.radius, p.minRadius, p.maxRadius), intensity: mix(p.intensity, p.minIntensity, p.maxIntensity) }
}
