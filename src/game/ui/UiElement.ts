import Phaser from "phaser"
import { Creature } from "../creature/Creature"
import { Game } from "../scenes/Game"

type Opts = {
    offsetX?: number
    offsetY?: number
}

export type UiElementChildren = (Phaser.GameObjects.Graphics | Phaser.GameObjects.Text)

export class UiElement {
    scene: Game
    target: Creature
    offsetX: number
    offsetY: number
    elements: UiElementChildren[]
    /** Last position applied to the children; NaN forces the next update. */
    private appliedX = Number.NaN
    private appliedY = Number.NaN
    /** Running fade-out, stopped when the element is destroyed or faded again. */
    private fadeTween?: Phaser.Tweens.Tween

    constructor(target: Creature, opts: Opts = {}, elements: UiElementChildren[]) {
        this.scene = target.scene
        this.target = target

        this.offsetX = opts.offsetX ?? 0
        this.offsetY = opts.offsetY ?? 0
        this.elements = [...elements]

        this.setVisible(true)
        this.updatePosition()
    }

    /**
     * Follows the target. Called every frame by the creature, so the children are only
     * moved when the resulting position changed (units standing still cost a comparison).
     */
    updatePosition() {
        if (!this.target) return
        const x = this.target.x + this.offsetX
        const y = this.target.y + this.offsetY
        if (x === this.appliedX && y === this.appliedY) return

        this.appliedX = x
        this.appliedY = y
        for (const item of this.elements) item.setPosition(x, y)
    }

    /** Forces the next `updatePosition` to move the children (offsets or children changed). */
    invalidatePosition() {
        this.appliedX = Number.NaN
        this.appliedY = Number.NaN
    }

    /** Changes the offsets from the target; the children follow on the next update. */
    setOffset(offsetX: number, offsetY: number) {
        if (offsetX === this.offsetX && offsetY === this.offsetY) return
        this.offsetX = offsetX
        this.offsetY = offsetY
        this.invalidatePosition()
    }

    setDepth(d: number) {
        this.elements.forEach((item) => item.setDepth(item instanceof Phaser.GameObjects.Text ? d + 1 : d))
    }

    setVisible(v: boolean) {
        this.elements.forEach((item) => item.setVisible(v))
    }

    setAlpha(a: number) {
        this.elements.forEach((item) => item.setAlpha(a))
    }

    destroy() {
        this.stopFade()
        this.elements.forEach((item) => item.destroy())
        // @ts-expect-error help GC
        this.target = undefined
    }

    fadeOut() {
        this.stopFade()
        this.fadeTween = this.scene.tweens.add({
            targets: { a: 1 },
            a: 0,
            duration: 300,
            onUpdate: (_tw, target: any) => {
                this.setAlpha(target.a)
            },
            onComplete: () => {
                this.fadeTween = undefined
                this.setVisible(false)
            },
        })
    }

    private stopFade() {
        const tween = this.fadeTween
        if (!tween) return
        this.fadeTween = undefined
        tween.stop()
        this.scene?.tweens?.remove(tween)
    }

    reset() {
        this.setAlpha(1)
        this.setVisible(true)
        this.invalidatePosition()
    }
}
