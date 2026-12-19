import type { Game } from "../scenes/Game"
import { SMOKE_BURST_PARTICLES } from "./Blood"
import { ParticleBurstPool } from "./ParticleBurstPool"
import { FxLifecycle } from "./FxLifecycle"
import { shadowStepVisuals } from "./visual/EffectVisualRegistry"

type Point = { x: number; y: number; depth: number }
type Phase = keyof typeof shadowStepVisuals

/** A pair of independent world-space puffs. No Arcade bodies or creature listeners. */
export class ShadowStepSmokeFx {
    private readonly sprites = new Set<Phaser.GameObjects.Sprite>()
    private readonly release?: Record<Phase, () => void>
    private cancelled = false
    private arrived = false

    constructor(
        private readonly scene: Game,
        from: Point
    ) {
        if (scene.particleBursts instanceof ParticleBurstPool) {
            this.release = scene.particleBursts.reserveSmokePair(SMOKE_BURST_PARTICLES, () => {
                this.cancelled = true
                for (const sprite of this.sprites) sprite.destroy()
            })
            if (!this.release) this.cancelled = true
        }
        this.play("departure", from)
    }

    arrive(at: Point) {
        if (this.arrived) return
        this.arrived = true
        this.play("arrival", at)
    }

    private play(phase: Phase, { x, y, depth }: Point) {
        if (this.cancelled) return
        const scene = this.scene
        const visual = shadowStepVisuals[phase]
        const sprite = scene.add.sprite(x, y, visual.textureKey, visual.firstFrame)
        this.sprites.add(sprite)
        sprite.setDepth(depth - 0.25)
        const finish = () => sprite.destroy()
        // Lethal damage can emit idle between departure and arrival. Show that frame once.
        const end = () => {
            if (scene.roundFlow?.isEnding !== true) return finish()
            scene.events.once("render", finish)
            life.addDisposer(() => scene.events.off("render", finish))
        }
        const life = new FxLifecycle(scene.events, end)
        sprite.once("destroy", () => {
            this.sprites.delete(sprite)
            this.release?.[phase]()
            // A reset during the hit can tear down the departure before arrive() runs.
            if (!this.arrived) {
                this.cancelled = true
                this.release?.arrival()
            }
            life.release()
        })
        scene.events.once("shutdown", finish)
        life.addDisposer(() => scene.events.off("shutdown", finish))
        scene.perRoundFx.add(sprite)
        sprite.once("animationcomplete", finish)
        sprite.once("animationstop", finish)
        sprite.play(visual.createAnimation(sprite))
        if (scene.roundFlow?.isEnding === true) end()
        else life.start()
    }
}
