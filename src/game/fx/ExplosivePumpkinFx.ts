import { FxSprite } from "./FxSprite"
import type { Game } from "../scenes/Game"
import { combatDelta, combatNow } from "../systems/CombatClock"
import { fireVisuals } from "./visual/EffectVisualRegistry"
import { ExplosivePumpkinTiming } from "./ExplosivePumpkinTiming"

interface PumpkinAtlas {
    animations: { play: string[] }
    clips: { play: { fps: number; phases: [string, number][] } }
}

export class ExplosivePumpkinFx extends FxSprite {
    private readonly fuse = new ExplosivePumpkinTiming()
    private readonly frames: string[]
    private readonly rupture: number
    private readonly frameMs: number
    private burstStart?: number
    private index = 0

    constructor(scene: Game, x: number, y: number, scale = 0.5) {
        super(scene, x, y, fireVisuals.pumpkin.textureKey, 1)
        const { animations, clips } = scene.textures.get(this.sprite).customData as PumpkinAtlas
        this.frames = animations.play
        const phase = clips.play.phases.find(([name]) => name === "rupture")!
        this.rupture = Math.ceil(phase[1] * this.frames.length)
        this.frameMs = 1000 / clips.play.fps
        this.setScale(this.scaleX * scale)
        scene.perRoundFx.add(this)
        const onShutdown = () => this.cleanup()
        scene.events.once("shutdown", onShutdown)
        this.lifecycle.addDisposer(() => scene.events.off("shutdown", onShutdown))
        this.addLightEffect({
            color: 0xff6600,
            intensity: 1,
            radius: 70,
            minRadius: 60,
            maxRadius: 110,
            minIntensity: 1,
            maxIntensity: 2,
            duration: 320,
        })
    }

    override initAnimation() {
        // Keep Phaser's stop event, but sample the frames from the combat clock only.
        this.play({ key: fireVisuals.pumpkin.createAnimation(this), timeScale: 0 })
    }

    override preUpdate(time: number, delta: number) {
        super.preUpdate(time, delta)
        const dt = combatDelta(this.scene, delta)
        if (this.burstStart !== undefined) {
            const index = this.rupture + Math.floor((combatNow(this.scene) - this.burstStart) / this.frameMs)
            if (index >= this.frames.length) return this.cleanup()
            this.sample(index)
            return
        }
        this.advanceFuse(dt)
    }

    get pendingMs() { return this.burstStart === undefined ? this.fuse.elapsedMs : undefined }

    advanceFuse(dt: number) {
        const action = this.fuse.advance(dt)
        if (action === "discard") return this.cleanup()
        if (action === "arm") this.lifecycle.delayedCall(this.scene.time, 0, () => this.detonate())
        this.sample(Math.min(this.rupture - 1, Math.floor(this.fuse.progress * this.rupture)))
    }

    private sample(index: number) {
        if (index === this.index) return
        this.index = index
        this.setFrame(this.frames[index])
    }

    private detonate() {
        this.burstStart = combatNow(this.scene)
        this.sample(this.rupture)
        this.setScale(this.scaleX * 2)
        this.scene.cameras.main.shake(100, 0.01)
        if (this.light) {
            this.lightTween?.stop()
            this.light.radius = 180
            this.light.intensity = 2.5
        }
        this.onExplode()
    }

    onExplode() {}
}
