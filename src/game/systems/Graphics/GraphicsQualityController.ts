/**
 * Scene-owned graphics quality state. Holds the selected preset and the effective profile,
 * persists the choice and re-applies it in place to every registered consumer (arena atmosphere,
 * NPC glows, creature auras, the shared particle pool, the dynamic light budget).
 * Nothing is recreated on a switch, so presets never stack lights, particles or filters.
 */

import type { StorageLike } from "../../tools/RunStorage"
import {
    GraphicsCapabilities,
    GraphicsPreset,
    GraphicsProfile,
    isGraphicsPreset,
    loadGraphicsPreset,
    resolveGraphicsProfile,
    saveGraphicsPreset,
} from "./GraphicsQuality"
import { LightBudget, LightFactory } from "./LightBudget"

export const UI_GRAPHICS_PRESET_EVENT = "ui-graphics-preset"
export const GET_GRAPHICS_PRESET_EVENT = "get-graphics-preset"
export const GRAPHICS_PRESET_EVENT = "graphics-preset"

export interface GraphicsPresetState {
    preset: GraphicsPreset
    /** Canvas renderer: lights and glow are not available whatever the preset. */
    canvasLimited: boolean
}

export interface GraphicsQualityConsumer {
    applyGraphicsProfile(profile: GraphicsProfile): void
}

export interface GraphicsQualityBus {
    on(event: string, handler: (...args: never[]) => void): unknown
    off(event: string, handler: (...args: never[]) => void): unknown
    emit(event: string, ...args: unknown[]): unknown
}

export interface GraphicsQualityOptions<L> {
    capabilities: GraphicsCapabilities
    bus: GraphicsQualityBus
    lights: LightFactory<L>
    storage?: StorageLike
    /** Extra consumers looked up on every switch (e.g. the creatures alive at that moment). */
    collectDynamicConsumers?: () => Iterable<GraphicsQualityConsumer>
}

export class GraphicsQualityController<L = unknown> {
    private presetValue: GraphicsPreset
    private profileValue: GraphicsProfile
    private readonly consumers = new Set<GraphicsQualityConsumer>()
    readonly lightBudget: LightBudget<L>
    private disposed = false

    private readonly onUiPreset = (preset: unknown) => {
        if (isGraphicsPreset(preset)) this.setPreset(preset)
    }

    private readonly onGetPreset = () => this.emitState()

    constructor(private readonly options: GraphicsQualityOptions<L>) {
        this.presetValue = loadGraphicsPreset(options.storage)
        this.profileValue = resolveGraphicsProfile(this.presetValue, options.capabilities)
        this.lightBudget = new LightBudget(options.lights, this.profileValue.lights.maxDynamicLights)
        options.bus.on(UI_GRAPHICS_PRESET_EVENT, this.onUiPreset)
        options.bus.on(GET_GRAPHICS_PRESET_EVENT, this.onGetPreset)
    }

    get preset(): GraphicsPreset {
        return this.presetValue
    }

    get profile(): GraphicsProfile {
        return this.profileValue
    }

    get canvasLimited(): boolean {
        return !this.options.capabilities.webgl
    }

    get state(): GraphicsPresetState {
        return { preset: this.presetValue, canvasLimited: this.canvasLimited }
    }

    get consumerCount(): number {
        return this.consumers.size
    }

    /** Registers and applies the current profile at once; returns the unregister function. */
    register(consumer: GraphicsQualityConsumer): () => void {
        if (this.disposed) return () => {}
        this.consumers.add(consumer)
        consumer.applyGraphicsProfile(this.profileValue)
        return () => {
            this.consumers.delete(consumer)
        }
    }

    unregister(consumer: GraphicsQualityConsumer): void {
        this.consumers.delete(consumer)
    }

    setPreset(preset: GraphicsPreset): void {
        if (this.disposed || !isGraphicsPreset(preset)) return

        saveGraphicsPreset(preset, this.options.storage)
        if (preset !== this.presetValue) {
            this.presetValue = preset
            this.profileValue = resolveGraphicsProfile(preset, this.options.capabilities)
            this.lightBudget.setLimit(this.profileValue.lights.maxDynamicLights)
            this.applyToAll()
        }
        this.emitState()
    }

    emitState(): void {
        if (this.disposed) return
        this.options.bus.emit(GRAPHICS_PRESET_EVENT, this.state)
    }

    private applyToAll(): void {
        for (const consumer of [...this.consumers]) {
            try {
                consumer.applyGraphicsProfile(this.profileValue)
            } catch (error) {
                console.error("Error applying graphics profile:", error)
            }
        }

        let dynamic: Iterable<GraphicsQualityConsumer> = []
        try {
            dynamic = this.options.collectDynamicConsumers?.() ?? []
        } catch (error) {
            console.error("Error collecting graphics consumers:", error)
        }
        for (const consumer of dynamic) {
            if (this.consumers.has(consumer)) continue
            try {
                consumer.applyGraphicsProfile(this.profileValue)
            } catch (error) {
                console.error("Error applying graphics profile:", error)
            }
        }
    }

    dispose(): void {
        if (this.disposed) return
        this.disposed = true
        this.options.bus.off(UI_GRAPHICS_PRESET_EVENT, this.onUiPreset)
        this.options.bus.off(GET_GRAPHICS_PRESET_EVENT, this.onGetPreset)
        this.consumers.clear()
        this.lightBudget.clear()
    }
}
