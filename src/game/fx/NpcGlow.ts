import type { GraphicsProfile } from "../systems/Graphics/GraphicsQuality"
import type { GraphicsQualityConsumer } from "../systems/Graphics/GraphicsQualityController"
import { graphicsProfileOf } from "../systems/Graphics/SceneGraphics"
import { GlowHost, OnDemandGlow } from "./OnDemandGlow"

export const NPC_GLOW_HOVER_STRENGTH = 5
export const NPC_GLOW_DRAG_STRENGTH = 2
export const NPC_GLOW_REST_STRENGTH = 0.5
const NPC_GLOW_TWEEN_MS = 250

/**
 * Hover/drag highlight of the tavern and the shopkeeper. The glow is attached only while it
 * shows; the faint resting glow after an interaction exists only when the profile allows it.
 */
export class NpcGlow implements GraphicsQualityConsumer {
    readonly glow: OnDemandGlow
    /** Last interaction requested by the host; decides the glow target after a preset switch. */
    private mode: "rest" | "hover" | "drag" = "rest"

    constructor(
        private readonly host: GlowHost,
        color: number
    ) {
        this.glow = new OnDemandGlow(host, { color, enabled: () => this.profile().glow.hoverGlow })
    }

    private profile(): GraphicsProfile {
        return graphicsProfileOf(this.host.scene)
    }

    private restStrength(): number {
        return this.profile().glow.idleNpcGlow ? NPC_GLOW_REST_STRENGTH : 0
    }

    hover(active = true): void {
        this.mode = active ? "hover" : "rest"
        this.glow.animateTo(active ? NPC_GLOW_HOVER_STRENGTH : this.restStrength(), NPC_GLOW_TWEEN_MS)
    }

    drag(active = true): void {
        this.mode = active ? "drag" : "rest"
        this.glow.animateTo(active ? NPC_GLOW_DRAG_STRENGTH : this.restStrength(), NPC_GLOW_TWEEN_MS)
    }

    /**
     * Re-targets the glow from the interaction state, not from its current strength: a fade-out
     * still running toward the old resting glow is cut when the new preset has no resting glow.
     */
    applyGraphicsProfile(profile: GraphicsProfile): void {
        if (!profile.glow.hoverGlow) {
            this.glow.detach()
            return
        }
        if (this.mode === "rest" && !profile.glow.idleNpcGlow) this.glow.setStrength(0)
    }
}
