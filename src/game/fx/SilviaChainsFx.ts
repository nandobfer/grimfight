import type { SilviaPoint } from "../creature/classes/SilviaChains"
import type { Game } from "../scenes/Game"
import { graphicsProfileOf } from "../systems/Graphics/SceneGraphics"
import { Lifetime } from "../tools/Lifetime"
import { LINK_PITCH, SilviaChainGeometry } from "./SilviaChainGeometry"
import { silviaVisuals } from "./visual/EffectVisualRegistry"

interface Strand {
    start: SilviaPoint
    lateralOffset: number
    progress: number
}

type Piece = keyof typeof silviaVisuals
type Sprite = Phaser.GameObjects.Sprite

/** One cast, two independent paths. The owning skill supplies both clocks. */
export class SilviaChainsFx {
    private readonly life = new Lifetime()
    private readonly frames = new Map<Piece, string[]>()
    private readonly contact: Sprite
    private removeContact: () => void
    private readonly strands: ReturnType<SilviaChainsFx["strand"]>[]

    constructor(
        private readonly scene: Game,
        private readonly depth: number,
        chains: Strand[],
        end: SilviaPoint,
    ) {
        this.life.bindTo(scene.events, ["shutdown", "destroy"])
        try {
            this.contact = this.part("contact", 3).setVisible(false)
            this.strands = chains.map((chain) => this.strand(chain))
            this.flight(end)
        } catch (error) {
            this.destroy()
            throw error
        }
    }

    private strand(chain: Strand) {
        return {
            chain,
            path: new SilviaChainGeometry(),
            links: [] as Sprite[],
            source: this.part("source", 1),
            hook: this.part("hook", 2),
            pulses: [this.part("pulse", 1), this.part("pulse", 1)],
        }
    }

    private part(key: Piece, layer: number) {
        const visual = silviaVisuals[key]
        const sprite = this.scene.add.sprite(0, 0, visual.textureKey, visual.firstFrame)
        const remove = () => sprite.destroy()
        if (key === "contact") this.removeContact = remove
        this.life.add(remove)
        this.life.once(sprite, "destroy", () => {
            if (!this.life.disposed) {
                this.life.release(remove)
                this.destroy()
            }
        })
        visual.createAnimation(sprite)
        if (!this.frames.has(key)) {
            const data = this.scene.textures.get(visual.textureKey).customData as { animations: { play: string[] } }
            this.frames.set(key, data.animations.play)
        }
        return sprite.setDepth(this.depth + layer)
    }

    private frame(key: Piece, progress: number) {
        const frames = this.frames.get(key)!
        return frames[Math.min(frames.length - 1, Math.floor(progress * frames.length))]
    }

    flight(end: SilviaPoint) {
        if (this.life.disposed) return
        for (const strand of this.strands) this.draw(strand, strand.chain.start, end)
    }

    pull(left: SilviaPoint, right: SilviaPoint, end: SilviaPoint, progress: number) {
        if (this.life.disposed) return
        this.draw(this.strands[0], left, end, progress)
        this.draw(this.strands[1], right, end, progress)
        this.contact
            .setVisible(progress < 0.65)
            .setPosition(end.x, end.y)
            .setFrame(this.frame("contact", progress / 0.65))
    }

    private draw(strand: ReturnType<SilviaChainsFx["strand"]>, start: SilviaPoint, end: SilviaPoint, pull?: number) {
        const { chain, path, links, source, hook, pulses } = strand
        const p = pull ?? 0
        path.update(start, end, pull === undefined ? chain.progress : 1, chain.lateralOffset * (1 - p) ** 4)
        path.sample(0)
        source
            .setPosition(start.x, start.y)
            .setRotation(path.angle)
            .setFrame(this.frame("source", pull === undefined ? chain.progress : 1))
        path.sample(path.length)
        hook.setPosition(path.px, path.py)
            .setRotation(path.angle)
            .setFrame(this.frame("hook", p * 3))
        // Index from the hook: the partial pitch disappears under the hand seal.
        while (links.length < path.count) links.push(this.part("link", 0).setFrame(this.frames.get("link")![links.length % 2]))
        for (let i = 0; i < links.length; i++) {
            const link = links[i].setVisible(i < path.count)
            if (i >= path.count) continue
            path.sample(path.length - (i + 0.5) * LINK_PITCH)
            link.setPosition(path.px, path.py).setRotation(path.angle)
        }
        const detail = graphicsProfileOf(this.scene).particles.quantityScale
        for (let i = 0; i < pulses.length; i++) {
            const phase = p * 1.45 - i * 0.45
            const show = pull !== undefined && phase >= 0 && phase < 1 && path.length > 22 && (!i || detail > 0.6)
            pulses[i].setVisible(show)
            if (!show) continue
            path.sample(path.length * (1 - phase))
            pulses[i].setPosition(path.px, path.py).setRotation(path.angle + Math.PI).setFrame(this.frame("pulse", phase))
        }
    }

    /** A lethal hit can end the round synchronously, before the camera draws the flash. */
    endFlight() {
        if (this.life.disposed) return
        if (this.contact.visible) {
            this.life.release(this.removeContact)
            const flash = new Lifetime().bindTo(this.scene.events, ["render", "shutdown", "destroy"])
            flash.add(this.removeContact)
            flash.once(this.contact, "destroy", () => flash.release(this.removeContact).dispose())
        }
        this.destroy()
    }

    destroy() {
        this.life.dispose()
    }
}
