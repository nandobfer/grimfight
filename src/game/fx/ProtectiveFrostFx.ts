import type { Game } from "../scenes/Game"
import { EventBus } from "../tools/EventBus"
import { FxLifecycle } from "./FxLifecycle"
import { snowVisuals } from "./visual/EffectVisualRegistry"

/** One round-owned sprite anchors the sweep; its siblings have no physics or timers. */
export class ProtectiveFrostFx {
    private readonly lifecycle = new FxLifecycle(EventBus, () => this.destroy())
    private readonly bands: Phaser.GameObjects.Sprite[] = []
    private readonly arena: Pick<Game['arena'],'x'|'y'|'width'|'height'>

    constructor(scene: Game, depth: number, onCancel: () => void, center?:{x:number;y:number}) {
        const r=training.detection
        this.arena = center?{x:center.x-r,y:center.y-r,width:r*2,height:r*2}:scene.arena
        const visual = snowVisuals.frost
        this.lifecycle.start()
        this.lifecycle.addDisposer(onCancel)
        for (let i = 0; i < 6; i++) {
            const band = scene.add.sprite(0, 0, visual.textureKey, visual.firstFrame)
            this.bands.push(band)
            const key = visual.createAnimation(band)
            const count = scene.anims.get(key).frames.length
            const scale = band.scaleX * (1.25 + (i % 3) * 0.18)
            band.setScale(scale, i % 2 ? -scale : scale)
            band.setDepth(depth).setAlpha(0)
            band.play({ key, startFrame: (i * 5) % count })
            if (i === 0||center) scene.perRoundFx.add(band)
            const removed = () => this.destroy(band)
            band.once("destroy", removed)
            this.lifecycle.addDisposer(() => band.off("destroy", removed))
        }
    }

    update(progress: number, impact: number) {
        if (this.lifecycle.isReleased) return
        const { x, y, width, height } = this.arena
        const front = x + (width + 320) * (progress - 0.5)
        const pulse = Math.max(0, 1 - Math.abs(progress - impact) / 0.08)
        const opacity = Math.min(1, progress * 4, (1 - progress) * 4) * (0.54 + 0.31 * pulse)
        for (let i = 0; i < this.bands.length; i++) {
            const band = this.bands[i]
            const wave = Math.sin(progress * Math.PI * 4 + i * 0.75) * 18
            band.setPosition(front + 43 * Math.sin(i * 4), y + height * (i * 0.12 - 0.3) + wave)
            band.setAlpha(opacity)
        }
    }

    destroy(removed?: Phaser.GameObjects.Sprite) {
        if (this.lifecycle.isReleased) return
        this.lifecycle.release()
        for (const band of this.bands) if (band !== removed) band.destroy()
        this.bands.length = 0
    }
}
import {training} from '../systems/Adventure/AdventureTypes'
