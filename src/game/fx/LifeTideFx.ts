import type { Game } from "../scenes/Game"
import type { Creature } from "../creature/Creature"
import { tideVisuals } from "./visual/EffectVisualRegistry"
import { FxSprite } from "./FxSprite"

type Sample = { x: number; y: number; angle: number; offensive: boolean }

export function pearlPosition(u: Creature) {
    return { x: u.x + (u.facing === "right" ? 18 : -18) * u.scaleX, y: u.y - 31 * u.scaleY }
}

/** A short history of actual positions, independent of the number of bounces. */
export class LifeTideFx {
    private readonly sprites: Phaser.GameObjects.Sprite[] = []
    private readonly samples: Sample[] = []
    constructor(private scene: Game) {}

    draw(p: Sample) {
        const { scene, sprites, samples } = this
        const sample = samples.length === 8 ? samples.pop()! : ({} as Sample)
        sample.x = p.x
        sample.y = p.y
        sample.angle = p.angle
        sample.offensive = p.offensive
        samples.unshift(sample)
        for (let i = 0; i < samples.length; i++) {
            const s = samples[i],
                visual = s.offensive ? tideVisuals.deep : tideVisuals.surf
            const sprite = (sprites[i] ??= scene.add
                .sprite(s.x, s.y, visual.textureKey, visual.firstFrame)
                .setDepth(1001 - i * 0.01))
            if (sprite.texture.key !== visual.textureKey || !sprite.anims.isPlaying) {
                sprite.setTexture(visual.textureKey, visual.firstFrame)
                sprite.play(visual.createAnimation(sprite))
            }
            sprite
                .setPosition(s.x, s.y)
                .setRotation(s.angle)
                .setScale(0.5 - i * 0.04)
                .setAlpha(i === 0 ? 1 : (8 - i) * 0.06)
        }
    }
    destroy() {
        for (const sprite of this.sprites) sprite.destroy()
        this.sprites.length = 0
    }
}

export class LifeTideImpactFx extends FxSprite {
    private readonly visibleAtImpact: boolean
    private lethal = false
    markLethal() {
        this.lethal = true
    }
    get visibleToPeers() {
        if (this.kind === "pearl") return true
        if (this.kind === "death" || this.lethal) return this.visibleAtImpact
        return this.unit.visible
    }
    private static groups = new WeakMap<Game, { members: Set<LifeTideImpactFx>; dispose: () => void }>()
    constructor(
        scene: Game,
        private unit: Creature,
        private kind: "burst" | "bubble" | "pearl" | "death",
    ) {
        super(scene, unit.x, unit.y, tideVisuals[kind === "death" ? "burst" : kind].textureKey, 1)
        this.visibleAtImpact = unit.visible
        scene.perRoundFx.add(this)
        let group = LifeTideImpactFx.groups.get(scene)
        if (!group) {
            const members = new Set<LifeTideImpactFx>()
            const sync = () => {
                for (const fx of members) fx.sync()
            }
            scene.events.on("postupdate", sync)
            const dispose = () => {
                scene.events.off("shutdown", dispose)
                scene.events.off("postupdate", sync)
                LifeTideImpactFx.groups.delete(scene)
                for (const fx of members) fx.destroy()
            }
            group = { members, dispose }
            LifeTideImpactFx.groups.set(scene, group)
            scene.events.once("shutdown", dispose)
        }
        group.members.add(this)
        this.lifecycle.addDisposer(() => {
            group.members.delete(this)
            if (!group.members.size) group.dispose()
        })
        this.sync()
    }
    private sync() {
        const u = this.unit,
            pearl = this.kind === "pearl"
        if (!u.scene) return this.destroy()
        const p = pearl ? pearlPosition(u) : u
        this.setPosition(p.x, pearl ? p.y : p.y - 16 * u.scaleY)
            .setDepth(u.depth + 2)
            .setScale(u.scaleX * (pearl ? 0.16 : 0.5), u.scaleY * (pearl ? 0.16 : 0.5))
    }
}
