import type { Game } from "../scenes/Game"
import { EventBus } from "../tools/EventBus"
import { FxLifecycle } from "./FxLifecycle"

const BLUE = 0x287aff
const VIOLET = 0xa248ff
const CYAN = 0x86eeff

/** A stationary afterimage of an already resolved mana burst. */
export class LudensTempestFx {
    constructor(scene: Game, x: number, y: number, radius: number) {
        const graphic = scene.add.graphics().setPosition(x, y).setDepth(1000)
        scene.perRoundFx.add(graphic)
        const end = () => graphic.destroy()
        const life = new FxLifecycle(EventBus, end)
        graphic.once("destroy", () => life.release())
        life.start()

        const pulse = { progress: 0 }
        const draw = () => this.draw(graphic, radius, pulse.progress)
        draw()
        const tween = scene.tweens.add({
            targets: pulse,
            progress: 1,
            duration: 350,
            onUpdate: draw,
            onComplete: end,
        })
        life.addDisposer(() => {
            tween.stop()
            scene.tweens.remove(tween)
        })
    }

    private draw(g: Phaser.GameObjects.Graphics, radius: number, t: number) {
        const fade = 1 - t * t
        const wave = radius * (1 - 0.8 * Math.max(0, 1 - t / 0.7) ** 2)
        const core = radius * 0.23 * (1 - t * t)
        g.clear()
        g.fillStyle(VIOLET, 0.12 * fade).fillCircle(0, 0, wave)
        g.lineStyle(7, VIOLET, 0.3 * fade).strokeCircle(0, 0, wave - 3)
        g.lineStyle(2, CYAN, 0.85 * fade).strokeCircle(0, 0, wave)
        g.fillStyle(BLUE, 0.18 * fade).fillCircle(0, 0, wave * 0.7)

        // Golden-angle spacing and staggered lengths keep the burst irregular without combat RNG.
        for (let i = 0; i < 23; i++) {
            const angle = i * 2.39996 + t * 0.16
            const dx = Math.cos(angle)
            const dy = Math.sin(angle)
            const tip = wave * (0.5 + (i % 7) * 0.08)
            const tail = tip * (0.1 + 0.65 * t * t)
            const width = (4 + (i % 5)) * fade
            g.fillStyle(i % 2 ? VIOLET : BLUE, 0.95 * fade).fillTriangle(
                dx * tip, dy * tip,
                dx * tail - dy * width, dy * tail + dx * width,
                dx * tail + dy * width, dy * tail - dx * width
            )
            g.lineStyle(1.5, CYAN, 0.9 * fade).lineBetween(dx * tail, dy * tail, dx * tip, dy * tip)
        }
        g.fillStyle(BLUE, 0.42 * fade).fillCircle(0, 0, core * 1.5)
        g.fillStyle(CYAN, 0.6 * fade).fillCircle(0, 0, core)
        g.fillStyle(0xf4fbff, fade).fillCircle(0, 0, core * 0.56)
    }
}
