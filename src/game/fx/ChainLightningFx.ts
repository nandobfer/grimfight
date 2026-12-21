import {shareLines,type Line} from '../systems/Adventure/Multiplayer/AdventureLines'
import Phaser from "phaser"
import type { Game } from "../scenes/Game"
import { lightningVisuals, rodolfoVisuals } from "./visual/EffectVisualRegistry"
import { FxLifecycle } from "./FxLifecycle"
import { EventBus } from "../tools/EventBus"
import { acquireDynamicLight, releaseDynamicLight, shouldAnimateDynamicLights } from "../systems/Graphics/SceneGraphics"

const chainColorDark = 0x1e3a8a
const chainColorMid = 0x3b82f6
const chainColorBright = 0xdbeafe
const totalMs = 380

interface ChainPoint {
    x: number
    y: number
}

/** Preserve the captured route even when its visual endpoints move. */
export class ChainLightningFx {
    private readonly tracking: {
        unit: ChainPoint & { active: boolean }
        point: ChainPoint
        pulse: Phaser.GameObjects.Sprite
        offset: number
    }[] = []
    private readonly lines:Line[]=[]
    private readonly paths: ChainPoint[][]
    private readonly lifecycle = new FxLifecycle(EventBus, () => this.cleanup())

    private readonly graphic: Phaser.GameObjects.Graphics
    private light?: Phaser.GameObjects.Light
    private tween?: Phaser.Tweens.Tween
    private lightTween?: Phaser.Tweens.Tween

    private readonly stop = () => this.cleanup()

    /** A preset switch took the light back (already removed): drop its tween, keep the effect running unlit. */
    private readonly onLightRevoked = () => {
        if (this.lightTween) {
            this.lightTween.stop()
            this.scene.tweens.remove(this.lightTween)
            this.lightTween = undefined
        }
        this.light = undefined
    }

    constructor(
        private readonly scene: Game,
        caster: ChainPoint,
        targets: ChainPoint[],
        fate?: { follow: (ChainPoint & { active: boolean })[] },
    ) {
        const anchors = [{ x: caster.x, y: caster.y - 20 }, ...targets.map((target) => ({ x: target.x, y: target.y - 14 }))]

        this.paths = anchors.slice(1).map((to, index) => {
            const from = anchors[index]
            const segments = Math.max(3, Math.floor(Math.hypot(to.x - from.x, to.y - from.y) / 18))
            return [from, ...Array.from({ length: segments - 1 }, () => ({ x: 0, y: 0 })), to]
        })

        const depth = (scene.grid ? scene.grid.worldToCell(caster.x, caster.y)?.row ?? 0 : caster.y / 64) + 3
        this.graphic = this.scene.add.graphics().setDepth(depth).setBlendMode(Phaser.BlendModes.ADD)
        if(scene.usesBoard===false)shareLines(scene,this.graphic,this.lines)
        this.scene.perRoundFx.add(this.graphic)

        this.lifecycle.start()
        this.graphic.once("destroy", () => this.cleanup(false))
        scene.events.once("shutdown", this.stop)
        this.lifecycle.addDisposer(() => scene.events.off("shutdown", this.stop))
        const visual = fate ? rodolfoVisuals.pulse : lightningVisuals.chainlightning
        for (const [index, point] of anchors.entries()) {
            const pulse = scene.add.sprite(point.x, point.y, visual.textureKey, visual.firstFrame)
            if (fate) this.tracking.push({ unit: fate.follow[index], point, pulse, offset: index ? 14 : 20 })
            pulse.setDepth(depth).setBlendMode(Phaser.BlendModes.ADD)
            pulse.play(visual.createAnimation(pulse))
            let destroyed = false
            pulse.once("destroy", () => {
                destroyed = true
                this.cleanup()
            })
            this.lifecycle.addDisposer(() => {
                if (!destroyed) pulse.destroy()
            })
        }
        const first = anchors[1] ?? anchors[0]
        this.light = acquireDynamicLight(this.scene, first.x, first.y, 90, chainColorMid, 5, this.onLightRevoked)
        if (this.light && shouldAnimateDynamicLights(this.scene)) {
            this.lightTween = this.scene.tweens.add({
                targets: this.light,
                radius: { from: 40, to: 110 },
                intensity: { from: 6, to: 1 },
                duration: totalMs,
                ease: "Sine.easeOut",
            })
        }

        this.draw(0)
        let progress = 0
        if (fate) {
            // Arcade commits body displacement to sprites after the tween update.
            const follow = () => this.draw(progress, true)
            scene.events.on("postupdate", follow)
            this.lifecycle.addDisposer(() => scene.events.off("postupdate", follow))
        }

        this.tween = this.scene.tweens.addCounter({
            from: 0,
            to: 1,
            duration: totalMs,
            ease: "Linear",
            onUpdate: (activeTween: Phaser.Tweens.Tween) => {
                progress = activeTween.getValue() as number
                if (!fate) this.draw(progress)
            },
            onComplete: () => this.cleanup(),
            onStop: () => this.cleanup(),
        })
    }

    private draw(progress: number, follow = false): void {
        if (this.lifecycle.isReleased) return

        this.lines.length=0
        this.graphic.clear()
        const fate = this.tracking.length > 0
        if (follow) {
            for (const { unit, point, pulse, offset } of this.tracking) {
                if (!unit.active) continue
                point.x = pulse.x = unit.x
                point.y = pulse.y = unit.y - offset
            }
            const first = this.tracking[1]?.point
            if (first && this.light) {
                this.light.x = first.x
                this.light.y = first.y
            }
        }

        // Hold bright, then fade out over the last third.
        const fade = progress < 0.66 ? 1 : 1 - (progress - 0.66) / 0.34
        const jitter = 14 * (1 - progress * 0.6)

        for (let i = 0; i < this.paths.length; i++) {
            const points = this.paths[i]
            this.buildBolt(points, jitter, i + 1 + Math.floor(progress * 24) * 101)

            if(this.scene.usesBoard===false)for(const [width,color,alpha] of [[7,chainColorDark,0.3],[3,chainColorMid,0.8],[1.2,chainColorBright,0.95]])this.lines.push({depth:this.graphic.depth,width,color,alpha:alpha*fade,points})
            this.graphic.lineStyle(7, fate ? 0x6624ed : chainColorDark, 0.3 * fade)
            this.strokePoints(points)
            this.graphic.lineStyle(3, fate ? 0x855fff : chainColorMid, 0.8 * fade)
            this.strokePoints(points)
            this.graphic.lineStyle(1.2, chainColorBright, 0.95 * fade)
            this.strokePoints(points)
            if (fate) {
                const mid = points[Math.floor(points.length / 2)]
                const dx = mid.x - points[0].x,
                    dy = mid.y - points[0].y
                this.graphic.lineStyle(1, 0xbad8ff, 0.85 * fade)
                this.graphic.beginPath()
                this.graphic.moveTo(mid.x, mid.y)
                this.graphic.lineTo(mid.x - dy * 0.3, mid.y + dx * 0.3)
                this.graphic.lineTo(mid.x - dy * 0.38 + dx * 0.22, mid.y + dx * 0.38 + dy * 0.22)
                this.graphic.strokePath()
            }
        }
    }

    private buildBolt(points: ChainPoint[], jitter: number, seed: number): void {
        const segments = points.length - 1
        const from = points[0],
            to = points[segments]
        const nx = -(to.y - from.y)
        const ny = to.x - from.x
        const length = Math.hypot(nx, ny) || 1

        for (let i = 1; i < segments; i++) {
            const t = i / segments
            const baseX = from.x + (to.x - from.x) * t
            const baseY = from.y + (to.y - from.y) * t
            seed = (Math.imul(seed, 22695477) + 1) >>> 0
            const offset = (seed / 2147483648 - 1) * Math.min(jitter, length / 3)
            points[i].x = baseX + (nx / length) * offset
            points[i].y = baseY + (ny / length) * offset
        }
    }

    private strokePoints(points: ChainPoint[]): void {
        this.graphic.beginPath()
        this.graphic.moveTo(points[0].x, points[0].y)
        for (let i = 1; i < points.length; i++) {
            this.graphic.lineTo(points[i].x, points[i].y)
        }
        this.graphic.strokePath()
    }

    private cleanup(destroyGraphic = true): void {
        if (this.lifecycle.isReleased) return
        this.lifecycle.release()
        this.paths.length = 0
        this.tracking.length = 0

        if (this.tween) {
            this.tween.stop()
            this.scene.tweens.remove(this.tween)
            this.tween = undefined
        }

        if (this.lightTween) {
            this.lightTween.stop()
            this.scene.tweens.remove(this.lightTween)
            this.lightTween = undefined
        }

        if (this.light) {
            releaseDynamicLight(this.scene, this.light)
            this.light = undefined
        }

        if (destroyGraphic && this.graphic.active) {
            this.graphic.destroy(true)
        }
    }
}
