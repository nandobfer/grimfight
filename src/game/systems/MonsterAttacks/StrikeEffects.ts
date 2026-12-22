import Phaser from "phaser"
import { bossVisuals, dragonVisuals } from "../../fx/visual/EffectVisualRegistry"
import { shapeOf, type Strike } from "./StrikeGeometry"
import { drawStrike } from "./StrikeWarning"

export { drawStrike }

export type BossVisualTheme = keyof typeof bossVisuals


/**
 * Themed boss strike presentation: the boss atlas tiled over the strike, masked by its exact
 * geometry, building up during the warning and dissipating after the impact. Images are local
 * presentation; only the resolved strike decides damage.
 */
export class BossStrikeEffects {
    private images: Phaser.GameObjects.Image[] = []
    private readonly stencil: Phaser.GameObjects.Graphics
    private readonly mask: Phaser.Display.Masks.GeometryMask
    private readonly visual
    private frames
    private readonly flash
    private sequence = -1
    private elapsed = 0
    private impact?: Strike
    private lastFrame = -1
    private finishing = false
    private readonly floorSeal: boolean

    constructor(private scene: Phaser.Scene, theme: BossVisualTheme) {
        this.floorSeal = theme === 'dragons-lair' || theme === 'celestial-temple' || theme === 'abyssal-void'
        this.visual = bossVisuals[theme]
        this.frames = this.visual.atlas(scene.textures)
        this.stencil = scene.add.graphics().setVisible(false)
        this.mask = this.stencil.createGeometryMask()
        this.flash = scene.add.graphics().setDepth(11601)
    }

    private compose(s: Strike) {
        // All dragon tiles follow the seal's clip, including its rupture frame.
        const dragon=this.visual===bossVisuals['dragons-lair']
        const overlay=dragon && !s.lanes ? (s.dragonArt && Object.prototype.hasOwnProperty.call(dragonVisuals,s.dragonArt) ? dragonVisuals[s.dragonArt] :
            this.impact ? (s.shape==='strip' ? dragonVisuals.breath : s.shape==='circles' ? dragonVisuals.blast : dragonVisuals.sweep) : undefined) : undefined
        const art=overlay ?? this.visual
        this.frames=art.atlas(this.scene.textures)
        const tile = (x:number,y:number,size:number) => {
            const image = this.scene.add.image(x,y,art.textureKey,art.firstFrame)
            this.images.push(image)
            // The seal sits above the floor and below actors and health bars.
            image.setDepth(this.floorSeal ? -0.1 : 11602).setDisplaySize(size,size).setMask(this.mask)
            if (this.floorSeal) image.alpha = .7
            if(overlay) image.setRotation(s.angle)
        }
        // Canvas clips only the current path. Keep every subpath until the final clip().
        drawStrike(this.stencil.clear().beginPath(), {...s, spikes:false, remaining:s.duration},this.scene.game.renderer.type === Phaser.CANVAS)
        for (const part of s.lanes ?? [s]) {
            const {angle, origin, radius} = part
            if (shapeOf(part)==='strip') {
                const n = Math.max(1,Math.ceil(part.length/(radius*1.65)))
                for (let i=0;i<n;i++) {
                    const d = part.length*(i+.5)/n
                    tile(origin.x+d*Math.cos(angle),origin.y+d*Math.sin(angle),radius*2)
                }
            } else if (shapeOf(part)==='cone') tile(origin.x,origin.y,radius*2)
            else for (const p of part.points) tile(p.x,p.y,radius*2)
        }
    }

    resolve(s: Strike, sequence: number) {
        if (sequence < this.sequence || (sequence === this.sequence && this.impact)) return
        this.clear()
        this.sequence = sequence
        this.impact = s
        this.elapsed = 0
        this.compose(s)
        drawStrike(this.flash,s)
        // The scene can pause inside takeDamage, before the next simulation tick.
        this.tick(0, undefined, sequence)
    }

    /** Whether the impact burst is still dissipating. */
    get presenting() {
        return !!this.impact
    }

    // Paused Phaser scenes still render. Release the terminal burst only after presentation.
    finish() {
        if (!this.impact) return this.clear()
        if (this.finishing) return
        this.finishing = true
        this.scene.events.once('render', this.presented)
    }
    private presented = () => {
        this.scene.events.once('render', this.release)
    }
    private release = () => this.clear()

    tick(delta:number, warning:Strike|undefined, sequence:number) {
        const {names,clip} = this.frames
        const start = Math.ceil(clip.phases[1][1]*names.length)
        let frame: number
        if (this.impact && sequence <= this.sequence) {
            frame = start + Math.floor(this.elapsed*clip.fps/1000)
            if (frame >= names.length) return this.clear()
            this.flash.setAlpha(1-(frame-start)/(names.length-start))
            this.elapsed += delta
        } else if (warning) {
            if (sequence !== this.sequence || !this.images.length) {
                this.clear()
                this.sequence = sequence
                this.compose(warning)
            }
            frame = Math.min(start-1,Math.floor(start*(1-warning.remaining/warning.duration)))
        } else return this.clear()
        if (this.lastFrame === frame) return
        this.lastFrame = frame
        for (const image of this.images) image.setFrame(this.frames.names[frame])
    }

    clear() {
        if (this.finishing) {
            this.scene.events.off('render', this.presented)
            this.scene.events.off('render', this.release)
            this.finishing = false
        }
        if (!this.images.length && !this.impact) return
        this.impact = undefined
        this.lastFrame = -1
        for (const image of this.images.splice(0)) image.destroy()
        this.stencil.clear()
        this.flash.clear()
    }
    destroy() {
        this.clear()
        this.mask.destroy()
        this.stencil.destroy()
        this.flash.destroy()
    }
}
