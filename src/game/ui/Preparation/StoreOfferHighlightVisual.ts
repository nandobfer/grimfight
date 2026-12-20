import type { PlaceRect } from '../../systems/Arena/ArenaPreparationLayout'
import { highlightGeometry, type StoreOfferHighlight } from './StoreOfferHighlight'

export class StoreOfferHighlightVisual {
    private readonly base: Phaser.GameObjects.Graphics
    private readonly light: Phaser.GameObjects.Graphics
    private pulse?: Phaser.Tweens.Tween
    private state: StoreOfferHighlight = 'none'
    private rect?: PlaceRect

    constructor(parent: Phaser.GameObjects.Container) {
        this.base = new Phaser.GameObjects.Graphics(parent.scene).setVisible(false)
        this.light = new Phaser.GameObjects.Graphics(parent.scene).setVisible(false)
        parent.add([this.base, this.light])
    }

    hide() {
        if (this.pulse?.parent) {
            this.pulse.stop()
            this.light.scene.tweens.remove(this.pulse)
        }
        this.pulse = undefined
        this.base.visible = this.light.visible = false
        this.state = 'none'
    }

    sync(state: StoreOfferHighlight, rect: PlaceRect) {
        if (state === this.state && rect === this.rect) return
        if (state !== this.state) this.hide()
        this.rect = rect
        this.state = state
        if (state === 'none') return

        const merge = state === 'merge'
        const base = this.base.clear().setVisible(true)
        const light = this.light.clear().setVisible(merge)
        const { width, height, ringHeight, gem } = highlightGeometry(rect)
        // Nested washes concentrate the glow at the feet on Canvas and WebGL alike.
        for (let i = 0; i < 9; i++) {
            const h = height * (1 - i * 0.085)
            base.fillStyle(merge ? 0xffc324 : 0xff9108, merge ? 0.17 : 0.12).fillEllipse(0, -h / 2, width - i * 1.5, h)
        }
        const y = -ringHeight / 2
        base.fillStyle(0xff9800, 0.62).fillEllipse(0, y, width, ringHeight)
        base.lineStyle(4, 0x301204).strokeEllipse(0, y, width, ringHeight)
        base.lineStyle(2, merge ? 0xffed78 : 0xffbd28).strokeEllipse(0, y, width, ringHeight)
        if (merge) {
            base.lineStyle(1.5, 0xfffee0).strokeEllipse(0, y, width * 0.74, ringHeight * 0.5)
            light.fillStyle(0xfff492, 0.55).fillEllipse(0, -height / 2, width, height)
        }
        for (const side of [-1, 1]) {
            const x = side * (width / 2 - gem), cy = -height * 0.54
            const points = [{x, y: cy-gem}, {x: x+gem*0.75, y: cy}, {x, y: cy+gem}, {x: x-gem*0.75, y: cy}]
            base.lineStyle(2.5, 0x432005).strokePoints(points, true)
            base.fillStyle(0xffca32).fillPoints(points, true)
            base.fillStyle(0xffffcf).fillTriangle(x, cy-gem, x+gem*0.75, cy, x-gem*0.75, cy)
            if (merge) {
                const tip = cy - gem * 2.2
                base.lineStyle(2, 0xfffaca).strokePoints([{x:x-gem,y:tip+gem},{x,y:tip},{x:x+gem,y:tip+gem}])
                light.fillStyle(0xffffff).fillPoints(points, true)
            }
        }
        if (merge && !this.pulse) {
            this.pulse = light.scene.tweens.add({ targets: light.setAlpha(1), alpha: 0.12, duration: 530, ease: 'Sine.easeInOut', yoyo: true, repeat: -1 })
        }
    }

    dispose() {
        this.hide()
        this.light.destroy()
        this.base.destroy()
    }
}
