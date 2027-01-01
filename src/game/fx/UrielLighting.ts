import type { Uriel } from "../creature/classes/Uriel"
import { heatPeriod, sealPeriod, slamMs, type SolarState } from "../creature/classes/UrielRules"
import { FANDRAL_FLAME_SLASH_IMPACT_PROGRESS as contact } from "../creature/classes/FandralFlameSlash"
import {
    acquireDynamicLight,
    delegateLight,
    releaseDynamicLight,
    shouldAnimateDynamicLights,
    type GraphicsAwareScene,
} from "../systems/Graphics/SceneGraphics"
import type { LightParams } from "./FxSprite"

type Sprite = Phaser.GameObjects.Sprite
const gold = 0xffda72

/** One handle per luminous sprite. DungeonLighting samples the same parameters
 * after physics and owns visibility, shadow masks and priority in Adventure. */
class Lamp {
    private light?: Phaser.GameObjects.Light
    private delegated = false
    private readonly params: LightParams = { color: gold, intensity: 0, radius: 0 }
    private readonly scene: Phaser.Scene
    constructor(private readonly sprite: Sprite) {
        this.scene = sprite.scene
    }
    private readonly revoke = () => {
        this.light = undefined
    }
    sync(radius: number, intensity: number, personal = false) {
        const s = this.sprite
        this.params.radius = radius
        this.params.intensity = intensity
        const emitter = "visualEmitter" in this.scene ? (this.scene as GraphicsAwareScene).visualEmitter : undefined
        if (personal && emitter?.signature) {
            emitter.signature(s, this.params)
            return
        }
        if (this.delegated) return
        if (emitter && delegateLight(s, this.params)) {
            this.delegated = true
            return
        }
        if (!shouldAnimateDynamicLights(this.scene)) return
        const l = (this.light ??= acquireDynamicLight(this.scene, s.x, s.y, radius, gold, intensity, this.revoke))
        if (!l) return
        l.setPosition(s.x, s.y)
        l.radius = radius
        l.intensity = intensity
    }
    dispose() {
        releaseDynamicLight(this.scene, this.light)
        this.light = undefined
    }
}

export class UrielLighting {
    private readonly personal: Lamp
    private readonly areas = new Map<Sprite, Lamp>()
    private readonly cuts = new Map<Sprite, { lamp: Lamp; progress: number }>()
    constructor(private readonly hero: Uriel) {
        this.personal = new Lamp(hero)
    }
    hide() {
        this.personal.dispose()
        ;(this.hero.scene as GraphicsAwareScene | undefined)?.visualEmitter?.signature?.(this.hero)
    }
    idle() {
        const u = this.hero
        if (u.active && u.visible && u.health > 0 && u.isTeamMember()) this.personal.sync(u.radius * 1.2 * u.scene.grid.cellW, 1.6, true)
        else this.hide()
    }
    cut(sprite: Sprite) {
        const cut = { lamp: new Lamp(sprite), progress: 0 }
        this.cuts.set(sprite, cut)
        sprite.once("destroy", () => {
            cut.lamp.dispose()
            this.cuts.delete(sprite)
        })
        return (progress: number) => {
            cut.progress = progress
        }
    }
    sync(state: SolarState, occupancy: number, cell: number) {
        const u = this.hero
        if (u.active && u.health > 0 && u.visible) {
            const pulse = (1 + Math.cos((2 * Math.PI * state.heat) / heatPeriod)) / 2
            const base = 2.1 + 0.2 * pulse + occupancy * 0.9
            const age = state.seals[state.seals.length - 1]?.elapsed
            const charge = state.cast ? state.cast.elapsed / slamMs : age === undefined ? 0 : Math.max(0, 1 - age / slamMs)
            this.personal.sync(u.radius * 1.2 * cell, base + (4.5 - base) * charge, true)
        } else this.hide()
        for (const cut of this.cuts.values()) {
            const flash = Math.max(0, 1 - Math.abs(cut.progress - contact) * 3)
            cut.lamp.sync(cell * (1 + flash), 1 + 3 * flash)
        }
    }
    area(sprite: Sprite, radius: number, elapsed: number, fade?: number) {
        let lamp = this.areas.get(sprite)
        if (!lamp) {
            this.areas.set(sprite, (lamp = new Lamp(sprite)))
            sprite.once("destroy", () => {
                this.areas.get(sprite)?.dispose()
                this.areas.delete(sprite)
            })
        }
        const pulse = Math.max(0, 1 - (4 * (elapsed % sealPeriod)) / sealPeriod)
        const impact = Math.max(0, 1 - elapsed / 320)
        lamp.sync(radius * (0.76 + 0.12 * impact), fade === undefined ? 0.85 + 0.8 * pulse + 2.95 * impact : 1.65 * fade)
    }
    dispose() {
        this.hide()
        for (const lamp of this.areas.values()) lamp.dispose()
        for (const cut of this.cuts.values()) cut.lamp.dispose()
        this.areas.clear()
        this.cuts.clear()
    }
}
