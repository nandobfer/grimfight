import {shareLines,type Line} from '../systems/Adventure/Multiplayer/AdventureLines'
import type { Game } from "../scenes/Game"
import type { RokmoraConstellation } from "../creature/classes/RokmoraConstellations"
import { rokmoraVisuals } from "./visual/EffectVisualRegistry"
import { graphicsProfileOf } from "../systems/Graphics/SceneGraphics"

/** Only links depend on two moving endpoints. All other strokes live in the atlas. */
export class RokmoraConstellationFx {
    private readonly line:Line={depth:0,color:0,width:1,alpha:1,points:[]}
    private readonly links: Phaser.GameObjects.Graphics
    private readonly figures: Record<RokmoraConstellation, Phaser.GameObjects.Sprite>
    private readonly stars: Phaser.GameObjects.Sprite[] = []
    private readonly fragments: Phaser.GameObjects.Sprite[] = []
    private previous: RokmoraConstellation = "archer"
    private phase: RokmoraConstellation = "archer"
    private lastX = 0
    private lastY = 0
    private count = 0
    private depth = 0

    constructor(private readonly scene: Game) {
        this.links = scene.add.graphics().setBlendMode(Phaser.BlendModes.ADD)
        if(scene.usesBoard===false)shareLines(scene,this.links,[this.line])
        this.figures = { archer: this.make("archer"), dragon: this.make("dragon"), chalice: this.make("chalice") }
    }

    private make(key: keyof typeof rokmoraVisuals) {
        const visual = rokmoraVisuals[key]
        const sprite = this.scene.add.sprite(0, 0, visual.textureKey, visual.firstFrame)
        sprite.play(visual.createAnimation(sprite))
        return sprite.setVisible(false)
    }

    private star(pool: Phaser.GameObjects.Sprite[], index: number, charged = false) {
        const key = charged ? "chargedStar" : this.phase === "dragon" ? "dragonStar" : this.phase === "chalice" ? "chaliceStar" : "star"
        const sprite = pool[index] ??= this.make(key)
        const visual = rokmoraVisuals[key]
        if (sprite.texture.key !== visual.textureKey) sprite.play(visual.createAnimation(sprite))
        return sprite
    }

    begin(x: number, y: number, depth: number, phase: RokmoraConstellation, transition: number, color: number, alpha: number) {
        this.depth = depth
        this.links.clear().setDepth(depth).lineStyle(1, color, alpha)
        this.line.points.length=0
        this.line.depth=depth;this.line.color=color;this.line.alpha=alpha
        this.count = 0
        // Leave the face and level badge open on the right of the orbit.
        x -= 19
        if (phase !== this.phase) {
            this.figures[this.previous].setVisible(false)
            this.previous = this.phase
            this.phase = phase
        }
        const old = this.figures[this.previous]
        const current = this.figures[phase]
        if (old !== current) {
            old.setVisible(transition < 1)
                .setPosition(x, y)
                .setDepth(depth + 1)
            old.setAlpha(1 - transition).setScale(1 + transition * 0.35)
        }
        const progress = old === current ? 1 : transition
        const particles = progress < 1 ? Math.ceil(6 * graphicsProfileOf(this.scene).particles.quantityScale) : 0
        for (let i = 0; i < Math.max(particles, this.fragments.length); i++) {
            const spark = this.star(this.fragments, i)
            if (i >= particles) {
                if (spark.visible) spark.setVisible(false).setActive(false)
                continue
            }
            spark.setVisible(true).setActive(true)
            const flare = Math.sin(Math.PI * progress)
            const angle = i * 2.4 + progress
            spark.setPosition(x + Math.cos(angle) * (12 + flare * 10), y + Math.sin(angle) * (6 + flare * 8))
            spark
                .setDepth(depth + 1)
                .setScale(0.38 * flare)
        }
        current
            .setVisible(true)
            .setDepth(depth + 1)
            .setPosition(x, y)
        current.setAlpha(progress).setScale(0.7 + 0.3 * progress)
    }

    point(x: number, y: number, size: number, alpha: number, charged = false) {
        if(this.scene.usesBoard===false)this.line.points.push({x,y})
        if (this.count) this.links.lineBetween(this.lastX, this.lastY, x, y)
        const sprite = this.star(this.stars, this.count, charged)
        sprite
            .setPosition(x, y)
            .setVisible(true)
            .setDepth(this.depth)
            .setScale(size / 5)
        sprite.setAlpha(Math.min(1, alpha))
        this.lastX = x
        this.lastY = y
        this.count++
    }

    trim(count = this.count) {
        while (this.stars.length > count) this.stars.pop()?.destroy()
    }

    destroy() {
        this.links.destroy()
        this.trim(0)
        for (const fragment of this.fragments) fragment.destroy()
        for (const figure of Object.values(this.figures)) figure.destroy()
    }
}
