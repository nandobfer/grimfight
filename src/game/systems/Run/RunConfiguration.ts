import type { ArenaDefinition, ArenaSizeId } from "../Arena/ArenaDefinition"
import { arenas, classic } from "../Arena/ArenaPresets"
import { initialAppearance, themes, type ArenaAppearance } from "../Arena/ArenaThemeRegistry"

export interface RunConfiguration {
    readonly mode: "infinite-tower"
    readonly arenaSizeId: ArenaSizeId
    readonly appearance: ArenaAppearance
}

export type RunLaunch = { kind: "new"; configuration: RunConfiguration } | { kind: "continue" }

export function readConfiguration(raw: unknown) {
    const input = raw as Partial<RunConfiguration> | null
    const size = arenas.find(a => a.id === input?.arenaSizeId) ?? classic
    const theme = themes.find(t => t.id === input?.appearance?.theme)?.id ?? initialAppearance.theme
    const seed = input?.appearance?.seed
    const value: RunConfiguration = {
        mode: "infinite-tower",
        arenaSizeId: size.id,
        appearance: { theme, seed: typeof seed === "number" && Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff ? seed : initialAppearance.seed },
    }
    const changed = input?.mode !== value.mode || input.arenaSizeId !== size.id || input.appearance?.theme !== theme || seed !== value.appearance.seed
    return { value, changed }
}

/** Fixed ally capacities belong to debug presets only. */
export function towerArena(configuration: RunConfiguration): ArenaDefinition {
    const preset = arenas.find(a => a.id === configuration.arenaSizeId) ?? classic
    if (preset === classic) return classic
    return { ...preset, capacity: { ...classic.capacity, enemies: preset.capacity.enemies } }
}
