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
        this.glow.animateTo(active ? NPC_GLOW_HOVER_STRENGTH : this.restStrength(), NPC_GLOW_TWEEN_MS)
    }

    drag(active = true): void {
        this.glow.animateTo(active ? NPC_GLOW_DRAG_STRENGTH : this.restStrength(), NPC_GLOW_TWEEN_MS)
    }

    applyGraphicsProfile(profile: GraphicsProfile): void {
        if (!profile.glow.hoverGlow) {
            this.glow.detach()
            return
        }
        if (!profile.glow.idleNpcGlow && this.glow.attached && this.glow.strength <= NPC_GLOW_REST_STRENGTH) {
            this.glow.detach()
        }
    }
}
