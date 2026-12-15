/**
 * Glow post FX attached only while it is visible. A permanently attached glow at strength 0
 * still costs a full post-processing pass every frame; this helper adds the glow when it is
 * needed and removes/destroys it once it fades back to zero or the owner is destroyed.
 */

type GlowFxLike = Phaser.FX.Glow
type GlowTweenLike = Phaser.Tweens.Tween

export interface GlowHost {
    /** WebGL only; Canvas game objects expose an FX component that draws nothing. */
    postFX?: Phaser.GameObjects.Components.FX | null
    scene?: { tweens: Phaser.Tweens.TweenManager }
    once?(event: "destroy", handler: () => void): unknown
}

export interface OnDemandGlowOptions {
    color: number
    /** Inner strength while the glow is attached. */
    innerStrength?: number
    /** Read on every request: false keeps the glow detached (preset off or Canvas). */
    enabled?: () => boolean
}

export class OnDemandGlow {
    private glow?: GlowFxLike
    private tween?: GlowTweenLike
    private disposed = false

    constructor(
        private readonly host: GlowHost,
        private readonly options: OnDemandGlowOptions
    ) {
        host.once?.("destroy", () => this.dispose())
    }

    get attached(): boolean {
        return Boolean(this.glow)
    }

    get strength(): number {
        return this.glow?.outerStrength ?? 0
    }

    private isEnabled(): boolean {
        return !this.disposed && (this.options.enabled?.() ?? true)
    }

    private ensure(): GlowFxLike | undefined {
        if (this.glow) return this.glow
        if (!this.isEnabled() || !this.host.postFX) return undefined
        const glow: GlowFxLike | undefined = this.host.postFX.addGlow(this.options.color, 0, this.options.innerStrength ?? 0)
        if (!glow) return undefined
        glow.outerStrength = 0
        this.glow = glow
        return glow
    }

    setColor(color: number): void {
        this.options.color = color
        if (this.glow) {
            try {
                this.glow.color = color
            } catch {}
        }
    }

    /** Tweens the outer strength; reaching zero detaches the glow. */
    animateTo(strength: number, duration: number, ease = "Sine.easeOut"): void {
        this.stopTween()
        if (strength <= 0) {
            if (!this.glow) return
        } else if (!this.ensure()) {
            return
        }

        const glow = this.glow
        const tweens = this.host.scene?.tweens
        if (!glow || !tweens || duration <= 0) {
            this.setStrength(strength)
            return
        }

        this.tween = tweens.add({
            targets: glow,
            outerStrength: strength,
            duration,
            ease,
            onComplete: () => {
                this.tween = undefined
                if (strength <= 0) this.detach()
            },
        })
    }

    /** Flash up to `strength` and back to zero, then detach. */
    flash(strength: number, duration: number, onComplete?: () => void): boolean {
        this.stopTween()
        const glow = this.ensure()
        const tweens = this.host.scene?.tweens
        if (!glow || !tweens) return false

        glow.outerStrength = 0
        this.tween = tweens.add({
            targets: glow,
            outerStrength: strength,
            duration: duration * 0.5,
            yoyo: true,
            ease: "Sine.easeInOut",
            onComplete: () => {
                this.tween = undefined
                this.detach()
                onComplete?.()
            },
        })
        return true
    }

    setStrength(strength: number): void {
        this.stopTween()
        if (strength <= 0) {
            this.detach()
            return
        }
        const glow = this.ensure()
        if (glow) glow.outerStrength = strength
    }

    private stopTween(): void {
        if (!this.tween) return
        const tween = this.tween
        this.tween = undefined
        tween.stop()
        this.host.scene?.tweens.remove(tween)
    }

    detach(): void {
        this.stopTween()
        const glow = this.glow
        if (!glow) return
        this.glow = undefined
        try {
            this.host.postFX?.remove(glow)
        } catch {}
        try {
            glow.destroy()
        } catch {}
    }

    dispose(): void {
        if (this.disposed) return
        this.detach()
        this.disposed = true
    }
}
