import type { Creature } from "../creature/Creature"
import type { Game } from "../scenes/Game"
import { combatNow } from "../systems/CombatClock"
import { graphicsProfileOf } from "../systems/Graphics/SceneGraphics"
import { EventBus } from "../tools/EventBus"
import { FxLifecycle } from "./FxLifecycle"
import { VitalDrainGeometry } from "./VitalDrainGeometry"
import { necromancyVisuals } from "./visual/EffectVisualRegistry"
import type { JsonAtlasEffectVisualDefinition } from "./visual/JsonAtlasEffectVisualDefinition"

export class VitalDrainChannel extends Phaser.GameObjects.Graphics {
    declare scene: Game
    private readonly lifecycle = new FxLifecycle(EventBus, () => this.destroy())
    private readonly curve = new VitalDrainGeometry()
    private readonly source: Phaser.GameObjects.Sprite
    private readonly receiver: Phaser.GameObjects.Sprite
    private readonly pulses: Phaser.GameObjects.Sprite[]

    constructor(
        readonly target: Creature,
        private readonly caster: Creature,
    ) {
        super(caster.scene)
        const scene = caster.scene
        scene.add.existing(this)
        scene.perRoundFx.add(this)
        this.source = this.part(necromancyVisuals.drainSource)
        this.receiver = this.part(necromancyVisuals.drainReceiver)
        this.pulses = Array.from({ length: 4 }, () => this.part(necromancyVisuals.drainPulse))
        const end = () => this.destroy()
        for (const unit of [target, caster])
            for (const event of ["died", "destroy"]) {
                unit.once(event, end)
                this.lifecycle.addDisposer(() => unit.off(event, end))
            }
        for (const event of ["shutdown", "destroy"]) {
            scene.events.once(event, end)
            this.lifecycle.addDisposer(() => scene.events.off(event, end))
        }
        const redraw = () => this.updateBeamPosition()
        scene.events.on("postupdate", redraw)
        this.lifecycle.addDisposer(() => scene.events.off("postupdate", redraw))
        this.lifecycle.start()
        redraw()
    }

    private part(visual: JsonAtlasEffectVisualDefinition) {
        const sprite = this.scene.add.sprite(0, 0, visual.textureKey, visual.firstFrame)
        sprite.play(visual.createAnimation(sprite))
        this.lifecycle.addDisposer(() => sprite.destroy())
        return sprite
    }

    private drawStrand(width: number, color: number, alpha: number) {
        const p = this.curve.points
        this.lineStyle(width, color, alpha)
        this.beginPath()
        this.moveTo(p[0], p[1])
        for (let i = 2; i < p.length; i += 2) this.lineTo(p[i], p[i + 1])
        this.strokePath()
    }

    updateBeamPosition() {
        if (this.lifecycle.isReleased) return
        const { target, caster, curve } = this
        if (!this.active || !target.active || !caster.active) return this.destroy()
        const time = combatNow(this.scene)
        const count = Math.max(1, Math.ceil(graphicsProfileOf(this.scene).particles.quantityScale * this.pulses.length))
        const depth = Math.max(caster.depth, target.depth) + 8
        this.clear()
        this.setDepth(depth)
        for (let i = 1; i <= Math.min(2, count - 1); i++) {
            curve.update(target, caster, time, i % 2 ? 1 : -1.5)
            this.drawStrand(1.5, 0xb282ff, 0.8)
        }
        curve.update(target, caster, time)
        this.drawStrand(7, 0x230e49, 0.78)
        this.drawStrand(4, 0x6832da, 1)
        this.drawStrand(1.5, 0x96eaff, 1)
        const p = curve.points
        this.source.setPosition(p[0], p[1]).setDepth(depth + 1)
        this.receiver.setPosition(p[p.length - 2], p[p.length - 1]).setDepth(depth + 1)
        for (let i = 0; i < this.pulses.length; i++) {
            const sprite = this.pulses[i]
            sprite.setVisible(i < count).setActive(i < count)
            if (i >= count) continue
            const t = (time * 0.00048 + i / count) % 1
            const angle = curve.sample(t)
            sprite
                .setPosition(curve.point.x, curve.point.y)
                .setRotation(angle)
                .setDepth(depth + 1)
                .setAlpha(Math.min(1, t * 12, (1 - t) * 12))
        }
    }

    override destroy(fromScene?: boolean) {
        if (this.lifecycle.isReleased) return
        this.lifecycle.release()
        super.destroy(fromScene)
    }
}
