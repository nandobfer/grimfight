import { FlashRing } from "../../fx/FlashRing"
import { OnDemandGlow } from "../../fx/OnDemandGlow"
import type { GraphicsProfile } from "../../systems/Graphics/GraphicsQuality"
import { graphicsProfileOf } from "../../systems/Graphics/SceneGraphics"
import { Lifetime } from "../../tools/Lifetime"
import type { Creature } from "../Creature"

/**
 * Glow effects drawn on a creature: the persistent aura glow (boss marker) and the short
 * flash (augment pick, untargetable phase). Visual only; never touches stats or combat. Every
 * glow ends with the creature's `destroy` event (aura lifetime, flash glow and flash ring).
 */
export class CreatureGlow {
    /** Current aura glow FX, while one is attached. */
    auraGlow?: Phaser.FX.Glow
    private auraGlowLifetime?: Lifetime
    /** Requested aura (color/intensity); kept so a preset switch can re-apply it in place. */
    private auraGlowSpec?: { color: number; maxIntensity: number }
    /** Flash glow, attached only during the flash. */
    private flashGlow?: OnDemandGlow
    private savedPipeline?: string
    /** Fallback flash drawn with Graphics (visible in WebGL and Canvas). */
    private flashRing?: FlashRing

    constructor(private readonly owner: Creature) {}

    /**
     * Aura glow. Its look follows the graphics profile: pulsing, static (no tween) or off.
     * The FX and tween live exactly as long as the creature (or until replaced/removed).
     */
    addAura(color: number, maxIntensity: number) {
        this.auraGlowSpec = { color, maxIntensity }
        this.applyAura()
    }

    removeAura() {
        this.auraGlowSpec = undefined
        this.removeAuraFx()
    }

    private applyAura() {
        this.removeAuraFx()
        const owner = this.owner
        const spec = this.auraGlowSpec
        if (!spec || !owner.postFX) return

        const mode = graphicsProfileOf(owner.scene).glow.bossAura
        if (mode === "off") return

        const glow = owner.postFX.addGlow(spec.color, 1, 0)
        glow.outerStrength = 6
        glow.innerStrength = 2
        this.auraGlow = glow

        const lifetime = new Lifetime()
        lifetime.add(() => {
            owner.postFX?.remove(glow)
            glow.destroy()
            if (this.auraGlow === glow) this.auraGlow = undefined
        })
        if (mode === "pulse") {
            lifetime.addTween(
                owner.scene.tweens.add({
                    targets: glow,
                    outerStrength: { from: 1, to: spec.maxIntensity },
                    innerStrength: { from: 1, to: spec.maxIntensity },
                    duration: 1500,
                    yoyo: true,
                    repeat: -1,
                    ease: "Sine.easeInOut",
                })
            )
        } else {
            const steady = (1 + spec.maxIntensity) / 2
            glow.outerStrength = steady
            glow.innerStrength = steady
        }
        lifetime.bindTo(owner, ["destroy"])
        this.auraGlowLifetime = lifetime
    }

    private removeAuraFx() {
        if (this.auraGlowLifetime) {
            this.auraGlowLifetime.dispose()
            this.auraGlowLifetime = undefined
        } else {
            this.auraGlow?.destroy()
        }
        this.auraGlow = undefined
    }

    /**
     * Short highlight. Uses a glow flash when the graphics profile allows post FX, otherwise
     * a ring drawn around the unit so the signal stays readable in every preset and in Canvas.
     */
    flash(color: number, intensity: number, duration: number) {
        const owner = this.owner
        if (graphicsProfileOf(owner.scene).glow.flashGlow && owner.postFX) {
            if (!this.flashGlow) this.flashGlow = new OnDemandGlow(owner, { color })
            this.flashGlow.setColor(color)

            // avoid doing Lights + Glow at once
            if (!this.savedPipeline) this.savedPipeline = owner.getPipelineName() ?? undefined
            owner.resetPipeline() // drop Light2D for the flash to halve passes

            const started = this.flashGlow.flash(intensity, duration, () => {
                if (!owner.active) return
                this.restorePipeline()
            })
            if (started) return
            this.restorePipeline()
        }

        if (!owner.scene) return
        if (!this.flashRing) this.flashRing = new FlashRing(owner)
        this.flashRing.play(color, duration)
    }

    /** Cancel a temporary highlight while preserving the persistent boss aura. */
    stopFlash() {
        this.flashRing?.stop()
        this.flashGlow?.detach()
        this.restorePipeline()
    }

    private restorePipeline() {
        const pipeline = this.savedPipeline
        this.savedPipeline = undefined
        if (pipeline) this.owner.setPipeline(pipeline)
    }

    /** Re-applies the glows after a graphics preset switch. */
    applyGraphicsProfile(profile: GraphicsProfile): void {
        if (this.auraGlowSpec) this.applyAura()
        if (!profile.glow.flashGlow && this.flashGlow?.attached) {
            this.flashGlow.detach()
            if (this.owner.active) this.restorePipeline()
        }
    }
}
