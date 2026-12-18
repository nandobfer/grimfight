import type { TitanicHydraCone } from "../systems/Items/TitanicHydraCone"
import { FxLifecycle } from "./FxLifecycle"

const FADE_MS = 250

export class TitanicHydraFx {
    constructor(scene: Phaser.Scene & { state?: string }, cone: TitanicHydraCone) {
        const graphic = scene.add.graphics({ x: cone.x, y: cone.y })
        graphic.setName("titanic-hydra").setRotation(cone.angle).setDepth(9000)
        this.draw(graphic, cone)

        const end = () => graphic.destroy()
        const lifecycle = new FxLifecycle(scene.events, end)
        graphic.once("destroy", () => lifecycle.release())
        // The next floor emits idle again before the finishing hit's first render.
        // A cone born after the wipe owns only its fade, timeout and shutdown cleanup.
        if (scene.state !== "idle") lifecycle.start()
        scene.events.once("shutdown", end)
        lifecycle.addDisposer(() => scene.events.off("shutdown", end))
        lifecycle.setMaxLifetime(scene.time, FADE_MS * 2)
        const fade = scene.tweens.add({ targets: graphic, alpha: 0, duration: FADE_MS, ease: "Quad.easeIn", onComplete: end })
        lifecycle.addDisposer(() => {
            fade.stop()
            fade.remove()
        })
    }

    private draw(g: Phaser.GameObjects.Graphics, { radius, halfAngle }: TitanicHydraCone) {
        const x = radius * Math.cos(halfAngle)
        const y = radius * Math.sin(halfAngle)
        g.fillStyle(0xa41412, 0.46).beginPath().moveTo(0, 0).lineTo(x, -y)
        g.arc(0, 0, radius, -halfAngle, halfAngle).closePath().fillPath()
        g.lineStyle(2, 0xff5022, 0.94).beginPath().moveTo(x, -y).lineTo(0, 0).lineTo(x, y).strokePath()
        g.lineStyle(5, 0xff6517).beginPath().arc(0, 0, radius - 2.5, -halfAngle, halfAngle).strokePath()
        g.lineStyle(2, 0xffdd78).beginPath().arc(0, 0, radius - 1, -halfAngle, halfAngle).strokePath()
        g.fillStyle(0xffac49, 0.85)
        for (const offset of [-0.6, 0, 0.6]) {
            const angle = offset * halfAngle
            const dx = Math.cos(angle)
            const dy = Math.sin(angle)
            const tip = radius - 7
            const start = radius * (offset ? 0.45 : 0.2)
            g.fillTriangle(dx * start, dy * start, dx * tip - dy * 2, dy * tip + dx * 2, dx * tip + dy * 2, dy * tip - dx * 2)
        }
    }
}
