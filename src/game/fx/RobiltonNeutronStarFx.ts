import type { Game } from "../scenes/Game"
import { combatNow } from "../systems/CombatClock"
import { graphicsProfileOf } from "../systems/Graphics/SceneGraphics"
import { RobiltonFx } from "./RobiltonFx"
import { robiltonVisuals } from "./visual/EffectVisualRegistry"

export class RobiltonNeutronStarFx extends RobiltonFx {
    progress = 0
    constructor(scene: Game, source: { x: number; y: number }, radius: number, depth: number, flying = false) {
        super(scene)
        const core = this.part("core", depth),
            ring = this.part("ring", depth + 1)
        if (!flying) core.setAlpha(0.8)
        const trail = flying
            ? Array.from({ length: 12 }, () => ({ sprite: this.part("trail", depth - 1, false).setVisible(false), born: -Infinity }))
            : []
        const frames = flying ? scene.anims.get(robiltonVisuals.trail.createAnimation(trail[0].sprite)).frames : []
        const start = combatNow(scene)
        let cursor = 0,
            lastX = source.x,
            lastY = source.y
        this.follow(() => {
            const now = combatNow(scene),
                p = flying ? 1 : this.progress
            const size = radius * (1 - (1 - p) ** 3),
                x = source.x,
                y = source.y - (flying ? 0 : 24)
            core.setPosition(x, y).setScale(size / 12)
            ring.setPosition(x, y)
                .setScale(size / 24)
                .setRotation(-0.32 + (flying ? 0 : 1 - p * p))
            if (!flying) return
            const count = Math.ceil(trail.length * graphicsProfileOf(scene).particles.quantityScale)
            if (now > start && (lastX !== x || lastY !== y)) {
                const item = trail[cursor++ % count]
                item.born = now
                item.sprite.setPosition(lastX, lastY).setRotation(Math.atan2(y - lastY, x - lastX))
                lastX = x
                lastY = y
            }
            for (let i = 0; i < trail.length; i++) {
                const { sprite, born } = trail[i],
                    age = (now - born) / 280
                if (!sprite.active) continue
                sprite.setVisible(i < count && age < 1)
                if (!sprite.visible) continue
                sprite.setFrame(frames[Math.floor(age * frames.length)].textureFrame)
                sprite.setAlpha(0.62 * (1 - age)).setScale((size * (1 - age * 0.7)) / 30)
            }
        })
    }
}
