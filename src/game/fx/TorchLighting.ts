import type { GraphicsProfile } from "../systems/Graphics/GraphicsQuality"
import type { GraphicsQualityConsumer } from "../systems/Graphics/GraphicsQualityController"
import { FireEffect, TORCH_MAX_INTENSITY, TORCH_MIN_INTENSITY } from "./FireEffect"

interface TorchClock {
    addEvent(config: { delay: number; loop: boolean; callback: () => void }): { remove(dispatchCallback?: boolean): void }
}

/**
 * Applies the torch flicker of the graphics profile to the fixed arena torches. In the stepped
 * mode a single scene timer updates every torch at a low rate instead of one tween per torch.
 */
export class TorchLighting implements GraphicsQualityConsumer {
    private timer?: { remove(dispatchCallback?: boolean): void }
    private stepMs = 0
    private disposed = false

    constructor(
        private readonly clock: TorchClock,
        private readonly torches: FireEffect[],
        private readonly random: () => number = Math.random
    ) {}

    get hasTimer(): boolean {
        return Boolean(this.timer)
    }

    applyGraphicsProfile(profile: GraphicsProfile): void {
        if (this.disposed) return
        const mode = profile.lights.torchFlicker
        for (const torch of this.torches) torch.setFlicker(mode)

        const stepMs = mode === "stepped" ? Math.max(1, profile.lights.torchStepMs) : 0
        if (stepMs === this.stepMs && (stepMs === 0 || this.timer)) return

        this.stopTimer()
        this.stepMs = stepMs
        if (stepMs > 0) {
            this.timer = this.clock.addEvent({ delay: stepMs, loop: true, callback: () => this.step() })
        }
    }

    private step(): void {
        for (const torch of this.torches) {
            if (!torch.active) continue
            torch.setLightIntensity(TORCH_MIN_INTENSITY + this.random() * (TORCH_MAX_INTENSITY - TORCH_MIN_INTENSITY))
        }
    }

    private stopTimer(): void {
        this.timer?.remove(false)
        this.timer = undefined
        this.stepMs = 0
    }

    dispose(): void {
        if (this.disposed) return
        this.disposed = true
        this.stopTimer()
    }
}
