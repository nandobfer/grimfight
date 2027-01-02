import { ProgressBar } from "../../ui/ProgressBar"
import type { Creature, CreatureResourceType } from "../Creature"

export const RESOURCE_BAR_COLORS: Record<CreatureResourceType, number> = {
    mana: 0x3498db,
    rage: 0xe74c3c,
    energy: 0xf1c40f,
}

const HEALTH_BAR_COLOR = 0x2ecc71

/**
 * The creature's own bars: health (with its shield overlay) and the current resource. It
 * only draws what the creature tells it; combat and resource rules stay elsewhere. Destroying
 * it is idempotent, so every teardown path (group clear, character UI, creature destroy) may
 * call it.
 */
export class CreatureHud {
    private readonly healthBar: ProgressBar
    private readonly resourceBar: ProgressBar
    private destroyed = false
    private readonly normalDepth: number
    get labelY(){return this.owner.y+this.healthBar.offsetY-3}

    constructor(private readonly owner: Creature) {
        this.healthBar = new ProgressBar(owner, { color: HEALTH_BAR_COLOR, offsetY: -50, interpolateColor: true })
        this.resourceBar = new ProgressBar(owner, { color: RESOURCE_BAR_COLORS.mana, offsetY: -45 })
        this.normalDepth = owner.depth + 10000
    }

    get isDestroyed() {
        return this.destroyed
    }

    /** Move both bars above a scaled sprite without stretching the bars themselves. */
    placeAbove(height: number, width?: number) {
        if (this.destroyed) return
        if (width) {
            this.resourceBar.resize(width)
            this.healthBar.resize(width)
        }
        this.resourceBar.setOffset(this.resourceBar.offsetX, -height - 6)
        this.healthBar.setOffset(this.healthBar.offsetX, this.resourceBar.offsetY - 5)
        this.updatePosition()
    }

    /** Fresh bars for a new round: full health, current shield and resource. */
    reset(resource: { type: CreatureResourceType; value: number; max: number }) {
        if (this.destroyed) return
        const { maxHealth, shield, health } = this.owner
        this.healthBar.reset()
        this.healthBar.redrawBg()
        this.healthBar.setValue(health, maxHealth)
        this.healthBar.setShield(shield, health, maxHealth)
        this.resourceBar.reset()
        this.resourceBar.setColor(RESOURCE_BAR_COLORS[resource.type])
        this.resourceBar.redrawBg()
        this.showResource(resource.value, resource.max)
    }

    showHealth() {
        if (this.destroyed) return
        this.healthBar.setValue(this.owner.health, this.owner.maxHealth)
    }

    showShield() {
        if (this.destroyed) return
        this.healthBar.setShield(this.owner.shield, this.owner.health, this.owner.maxHealth)
    }

    /** Full redraw of the health bar (background, fill and shield). */
    redrawHealth() {
        if (this.destroyed) return
        this.healthBar.redrawBg()
        this.showHealth()
        this.showShield()
    }

    setResourceType(type: CreatureResourceType) {
        if (this.destroyed) return
        this.resourceBar.setColor(RESOURCE_BAR_COLORS[type])
    }

    showResource(value: number, max: number) {
        if (this.destroyed) return
        this.resourceBar.setValue(value, max)
        if (this.owner.name === "luna" && !max) this.resourceBar.setVisible(false)
    }

    setVisible(visible: boolean) {
        if (this.destroyed) return
        this.healthBar.setVisible(visible)
        this.resourceBar.setVisible(visible && (this.owner.name!=="luna" || !!this.owner.baseMaxMana))
    }

    fadeOut() {
        if (this.destroyed) return
        this.healthBar.fadeOut()
        this.resourceBar.fadeOut()
    }

    /** Preserve the background, fill and shield stacking while crossing the courtyard. */
    setDragDepth(depth: number | undefined) {
        if (this.destroyed) return
        for (const bar of [this.healthBar, this.resourceBar]) {
            bar.elements.forEach((element, index) => element.setDepth((depth ?? this.normalDepth) + index))
        }
    }

    updatePosition() {
        if (this.destroyed) return
        this.healthBar.updatePosition()
        this.resourceBar.updatePosition()
    }

    destroy() {
        if (this.destroyed) return
        this.destroyed = true
        this.healthBar.destroy()
        this.resourceBar.destroy()
    }
}
