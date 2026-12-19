import type { Game } from "../scenes/Game"
import { acquireDynamicLight, releaseDynamicLight, shouldAnimateDynamicLights } from "../systems/Graphics/SceneGraphics"
import { Lifetime } from "../tools/Lifetime"
import { FireRayGeometry, RAY_CORE } from "./FireRayGeometry"
import { fireVisuals } from "./visual/EffectVisualRegistry"
import type { JsonAtlasEffectVisualDefinition } from "./visual/JsonAtlasEffectVisualDefinition"

type Point = { x: number; y: number }

/** All sprites sample the same cast counter. No independent playback or physics. */
export class FireRayFx {
    private readonly path = new FireRayGeometry()
    private readonly life = new Lifetime()
    private readonly source: Phaser.GameObjects.Sprite
    private readonly tip: Phaser.GameObjects.Sprite
    private readonly strips: Phaser.GameObjects.Sprite[] = []
    private readonly ignition: string[]
    private readonly front: string[]
    private readonly flow: string[]
    private readonly density: number
    private light?: Phaser.GameObjects.Light
    private pulse?: Phaser.Tweens.Tween
    private discharged = false

    constructor(
        private readonly scene: Game,
        private readonly depth: number,
        from: Point,
        to: Point,
        cancel: () => void,
    ) {
        const data = (visual: JsonAtlasEffectVisualDefinition) =>
            scene.textures.get(visual.textureKey).customData as {
                animations: { play: string[] }
                meta: { resolution: number }
            }
        this.source = this.part(fireVisuals.raySource)
        this.tip = this.part(fireVisuals.rayTip)
        this.ignition = data(fireVisuals.raySource).animations.play
        this.front = data(fireVisuals.rayTip).animations.play
        const strip = data(fireVisuals.raySegment)
        this.flow = strip.animations.play
        this.density = strip.meta.resolution
        this.life.bindTo(scene.events, ["shutdown", "destroy"])
        scene.perRoundFx.add(this.source)
        this.life.once(this.source, "destroy", () => {
            this.source.setActive(false)
            this.life.dispose()
            cancel()
        })
        this.path.update(from, to, 1)
        this.reserve(this.path.count)
        this.light = acquireDynamicLight(scene, from.x, from.y - 18, 150, 0xff6600, 1, () => this.dropLight())
        if (this.light && shouldAnimateDynamicLights(scene)) {
            this.pulse = scene.tweens.add({
                targets: this.light,
                radius: { from: 80, to: 120 },
                intensity: { from: 3, to: 4 },
                duration: 300,
                yoyo: true,
                repeat: -1,
                ease: "Sine.easeInOut",
            })
        }
        this.life.add(() => this.releaseLight())
        this.sample(from, to, 0, 0)
    }

    private part(visual: JsonAtlasEffectVisualDefinition) {
        const sprite = this.scene.add.sprite(0, 0, visual.textureKey, visual.firstFrame)
        visual.createAnimation(sprite)
        sprite.setDepth(this.depth)
        this.life.add(() => {
            if (sprite.active) sprite.destroy()
        })
        return sprite
    }

    private reserve(count: number) {
        while (this.strips.length < count) this.strips.push(this.part(fireVisuals.raySegment))
    }

    private dropLight() {
        this.pulse?.stop()
        this.pulse?.remove()
        this.pulse = undefined
        this.light = undefined
    }

    private releaseLight() {
        const light = this.light
        this.dropLight()
        if (light) releaseDynamicLight(this.scene, light)
    }

    interrupt() {
        if (this.discharged || this.life.disposed) return
        this.releaseLight()
        this.source.setVisible(false)
        this.tip.setVisible(false)
        for (const strip of this.strips) strip.setVisible(false)
    }

    sample(from: Point, to: Point, fraction: number, progress: number) {
        if (this.life.disposed) return
        const p = this.path
        p.update(from, to, fraction)
        this.reserve(p.count)
        this.source.setVisible(true).setPosition(p.x, p.y).setRotation(p.angle)
        this.source.setFrame(this.ignition[Math.min(this.ignition.length - 1, Math.floor(progress * this.ignition.length))])
        this.tip
            .setVisible(p.length > 0)
            .setPosition(p.endX, p.endY)
            .setRotation(p.angle)
        this.tip.setFrame(this.front[Math.min(this.front.length - 2, Math.floor(progress * (this.front.length - 1)))])
        const cos = Math.cos(p.angle),
            sin = Math.sin(p.angle)
        for (let i = 0; i < this.strips.length; i++) {
            const sprite = this.strips[i]
            sprite.setVisible(i < p.count)
            if (i >= p.count) continue
            const start = p.start(i),
                end = p.end(i),
                center = (start + end) / 2
            sprite.setPosition(p.x + center * cos, p.y + center * sin).setRotation(p.angle)
            sprite.setScale((end - start) / (RAY_CORE * this.density), 1 / this.density)
            sprite.setFrame(this.flow[(Math.floor(progress * this.flow.length) + i * 5) % this.flow.length])
        }
        this.light?.setPosition(p.endX, p.endY)
    }

    discharge(from: Point, to: Point) {
        this.discharged = true
        // Hand ownership to the render callback before damage can clear the round group.
        this.scene.perRoundFx.remove(this.source)
        this.sample(from, to, 1, 1)
        this.releaseLight()
        this.tip.setVisible(true).setFrame(this.front[this.front.length - 1])
        this.life.once(this.scene.game.events, "postrender", () => this.destroy())
    }

    destroy() {
        this.life.dispose()
    }
}
