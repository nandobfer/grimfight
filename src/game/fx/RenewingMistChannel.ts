import type { Creature } from "../creature/Creature"
import type { Game } from "../scenes/Game"
import { combatNow } from "../systems/CombatClock"
import { graphicsProfileOf } from "../systems/Graphics/SceneGraphics"
import { EventBus } from "../tools/EventBus"
import { FxLifecycle } from "./FxLifecycle"
import { RenewingMistGeometry } from "./RenewingMistGeometry"
import { chichiVisuals } from "./visual/EffectVisualRegistry"
import type { JsonAtlasEffectVisualDefinition } from "./visual/JsonAtlasEffectVisualDefinition"

export class RenewingMistChannel extends Phaser.GameObjects.Graphics {
    declare scene: Game
    private readonly pathGeometry = new RenewingMistGeometry()
    private readonly point = { x: 0, y: 0 }
    private readonly ahead = { x: 0, y: 0 }
    private readonly lifecycle = new FxLifecycle(EventBus, () => this.destroy())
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
        this.source = this.part(chichiVisuals.source)
        this.receiver = this.part(chichiVisuals.receiver)
        this.pulses = Array.from({ length: 3 }, () => this.part(chichiVisuals.pulse))
        const end = () => this.destroy()
        const redraw = () => this.updateBeamPosition()
        scene.events.on("postupdate", redraw)
        this.lifecycle.addDisposer(() => scene.events.off("postupdate", redraw))
        for (const unit of [caster, target])
            for (const event of ["died", "destroy"]) {
                unit.once(event, end)
                this.lifecycle.addDisposer(() => unit.off(event, end))
            }
        for (const event of ["shutdown", "destroy"]) {
            scene.events.once(event, end)
            this.lifecycle.addDisposer(() => scene.events.off(event, end))
        }
        this.lifecycle.start()
        this.updateBeamPosition()
    }

    private part(visual: JsonAtlasEffectVisualDefinition) {
        const sprite = this.scene.add.sprite(0, 0, visual.textureKey, visual.firstFrame)
        sprite.play(visual.createAnimation(sprite))
        this.lifecycle.addDisposer(() => sprite.destroy())
        return sprite
    }

    private strokeFlow(strand: number, width: number, color: number, alpha: number) {
        this.lineStyle(width, color, alpha)
        this.beginPath()
        this.moveTo(this.pathGeometry.start.x, this.pathGeometry.start.y)
        for (let i = 1; i <= 20; i++) {
            this.pathGeometry.sample(this.point, i / 20, strand)
            this.lineTo(this.point.x, this.point.y)
        }
        this.strokePath()
    }

    updateBeamPosition() {
        if (this.lifecycle.isReleased) return
        if (!this.active || !this.caster.active || !this.target.active) return this.destroy()
        const time = combatNow(this.scene, this.scene.time.now)
        const density = graphicsProfileOf(this.scene).particles.quantityScale
        const count = Math.ceil(density * 3)
        const depth = Math.max(this.caster.depth, this.target.depth) + 8
        this.clear()
        this.setDepth(depth)
        const path = this.pathGeometry
        path.update(this.caster, this.target, time)
        this.strokeFlow(0, 6, 0x004c3a, 0.55)
        this.strokeFlow(0, 4, 0x00df92, 0.74)
        this.strokeFlow(0, 1.5, 0xcbfff1, 0.95)
        if (count > 1) this.strokeFlow(1, 1.4, 0x62ffcc, 0.8)
        if (count > 2) this.strokeFlow(-1, 1, 0xbaff64, 0.72)
        this.source.setPosition(path.start.x, path.start.y).setDepth(depth + 1)
        this.receiver.setPosition(path.end.x, path.end.y).setDepth(depth + 1)
        for (let i = 0; i < this.pulses.length; i++) {
            const sprite = this.pulses[i]
            sprite.setVisible(i < count)
            if (i >= count) continue
            const t = (time / 920 + i / count) % 1
            path.sample(this.point, t)
            path.sample(this.ahead, t + 0.001)
            sprite.setPosition(this.point.x, this.point.y).setDepth(depth + 1)
            sprite.setRotation(Math.atan2(this.ahead.y - this.point.y, this.ahead.x - this.point.x))
        }
    }

    override destroy(fromScene?: boolean): void {
        if (this.lifecycle.isReleased) return
        this.lifecycle.release()
        super.destroy(fromScene)
    }
}
