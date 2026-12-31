import type { Creature } from "../creature/Creature"
import type { Game } from "../scenes/Game"
import { FxSprite } from "./FxSprite"
import { cassioVisuals } from "./visual/EffectVisualRegistry"

export class LastRitesFx extends FxSprite {
    private static readonly marks = new WeakMap<Game, {list:Set<LastRitesFx>; follow:()=>void}>()
    private marked?: Creature
    private baseSize = 1
    private victoryBurst = false

    protected override onLifecycleEnd() {
        // FxLifecycle also receives the repeated idle via the global EventBus.
        if (!this.victoryBurst) super.onLifecycleEnd()
    }

    private sync() {
        const unit = this.marked
        if (!unit?.active || !unit.scene || !unit.visible) return this.destroy()
        this.setPosition(unit.x, unit.y - 74 * unit.scaleY)
        this.setScale(this.baseSize * unit.scaleX, this.baseSize * unit.scaleY).setDepth(unit.depth + 1)
    }

    constructor(unit: Creature, kind: Exclude<keyof typeof cassioVisuals, "bolt">) {
        const scene = unit.scene
        super(scene, unit.x, unit.y, cassioVisuals[kind].textureKey, 1)
        if (kind === "shatter" && scene.state === "idle") {
            // Victory clears perRoundFx on the next frame. Let this final burst
            // finish during preparation, but never carry it into another battle.
            this.victoryBurst = true
            const stop = () => this.destroy()
            const onState = (state: string) => {
                if (state === "fighting") stop()
            }
            scene.events.on("gamestate", onState)
            scene.events.once("gameover", stop)
            scene.events.once("shutdown", stop)
            this.lifecycle.addDisposer(() => {
                scene.events.off("gamestate", onState)
                scene.events.off("gameover", stop)
                scene.events.off("shutdown", stop)
            })
        } else scene.perRoundFx.add(this)
        this.setDepth(unit.depth + (kind === "emerge" ? -0.1 : 1))
        if (kind === "mark") {
            this.marked = unit
            this.baseSize = this.scaleX
            let marks = LastRitesFx.marks.get(scene)
            if (!marks) {
                const list = new Set<LastRitesFx>()
                marks = {list,follow:()=>{for (const mark of list) mark.sync()}}
                LastRitesFx.marks.set(scene,marks)
                scene.events.on("postupdate", marks.follow)
            }
            marks.list.add(this)
            this.lifecycle.addDisposer(() => {
                marks.list.delete(this)
                if (!marks.list.size) {
                    scene.events.off("postupdate", marks.follow)
                    LastRitesFx.marks.delete(scene)
                }
            })
            this.sync()
        }
    }
}
