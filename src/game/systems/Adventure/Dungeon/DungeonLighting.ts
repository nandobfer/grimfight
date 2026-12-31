import Phaser from "phaser"
import type { Game } from "../../../scenes/Game"
import type { LightParams } from "../../../fx/FxSprite"
import { acquireDynamicLight, releaseDynamicLight, graphicsProfileOf } from "../../Graphics/SceneGraphics"
import { training, type Point } from "../AdventureTypes"
import type { DungeonVisibility } from "./DungeonVisibility"
import { DungeonOcclusion } from "./DungeonOcclusion"
import { DungeonLightPipeline } from "./DungeonLightPipeline"
import { DungeonShadowAtlas } from "./DungeonShadowAtlas"
import { emission, lightingProfile } from "./DungeonLightingProfile"

type Sprite = Phaser.GameObjects.Sprite
type Light = Phaser.GameObjects.Light
const key = "AdventureLight2D"
const heroLight = { color: 0xffdfa9, intensity: 2.45, radius: training.sight }
export class DungeonLighting {
    private pipeline?: DungeonLightPipeline
    private max = 0
    private effects = new Map<Sprite, { params: LightParams; start: number }>()
    private readonly signatures = new WeakMap<Point, LightParams>()
    signature(owner: Sprite, params?: LightParams) {
        if (this.signatures.get(owner) === params) return
        this.lamps.get(owner)?.setColor(params?.color ?? heroLight.color)
        if (params) this.signatures.set(owner, params)
        else this.signatures.delete(owner)
    }
    private lamps = new Map<Point, Light>()
    private sources = new Map<Light, DungeonOcclusion>()
    private masks = new Map<Point, DungeonOcclusion>()
    private pool: DungeonOcclusion[] = []
    private candidates = new Map<Point, LightParams>()
    private eligible: Sprite[] = []
    private retained = new Set<Light>()
    private readonly auxiliary = new Map<Light, DungeonOcclusion>()
    private get clock() {
        return this.scene.combatClock.nowMs
    }
    get light() {
        return this.lamps.values().next().value
    }
    get simplified() {
        return !this.pipeline?.atlas
    }
    constructor(
        private scene: Game,
        private sight: DungeonVisibility,
    ) {
        const renderer = scene.game.renderer
        if (!(renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) return
        const gl = renderer.gl
        if (gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS) < 3 || gl.getParameter(gl.MAX_TEXTURE_SIZE) < 2048) return
        this.max = Math.min(16, scene.lights.maxLights)
        try {
            const pipeline = new DungeonLightPipeline(scene.game, renderer)
            renderer.pipelines.add(key, pipeline)
            this.pipeline = pipeline
        } catch (error) {
            this.max = 0
            console.warn("Luz simplificada na Aventura: falha ao carregar shader", error)
        }
    }
    emitLight(sprite: Sprite, params: LightParams, elapsed = 0) {
        this.effects.set(sprite, { params, start: this.clock - elapsed })
    }
    emissionOf(sprite: Sprite) {
        const effect = this.effects.get(sprite)
        if (effect) return { params: effect.params, elapsed: Math.max(0, this.clock - effect.start) }
    }
    sync() {
        const { scene, sight, pipeline, candidates, eligible } = this
        const { count, step, ambient } = lightingProfile(graphicsProfileOf(scene), this.max,scene.appearance?.theme)
        scene.lights.setAmbientColor(ambient)
        candidates.clear()
        eligible.length = 0
        for (const hero of sight.sources.keys()) if (candidates.size < count) candidates.set(hero, heroLight)
        for (const [sprite] of this.effects) {
            if (!sprite.scene || !sprite.active) {
                this.effects.delete(sprite)
                continue
            }
            let visible = false
            for (const p of sight.sources.keys())
                if (sight.sees(p, sprite)) {
                    visible = true
                    break
                }
            if (visible) sprite.cameraFilter &= ~scene.camera.id
            else sprite.cameraFilter |= scene.camera.id
            if (visible && sprite.visible && sprite.alpha > 0 && sprite.scaleX && sprite.scaleY) eligible.push(sprite)
        }
        eligible.sort((a, b) => this.effects.get(b)!.params.radius - this.effects.get(a)!.params.radius)
        for (const sprite of eligible) {
            if (candidates.size >= count) break
            candidates.set(sprite, this.effects.get(sprite)!.params)
        }
        for (const [p, l] of this.lamps)
            if (!candidates.has(p)) {
                releaseDynamicLight(scene, l)
                this.lamps.delete(p)
            }
        for (const [p, m] of this.masks)
            if (!candidates.has(p)) {
                this.masks.delete(p)
                this.pool.push(m)
            }
        this.sources.clear()
        if (!pipeline) return
        if (pipeline.atlas && (!count || pipeline.atlas.step !== step)) {
            pipeline.atlas.dispose()
            pipeline.atlas = undefined
        }
        if (!count) {
            this.auxiliary.clear()
            this.retained.clear()
            return
        }
        pipeline.atlas ??= new DungeonShadowAtlas(scene, count, step)
        const budget = scene.graphicsQuality?.lightBudget
        if (budget) {
            this.retained.clear()
            for (const light of this.lamps.values()) this.retained.add(light)
            budget.reserve(count - candidates.size + this.retained.size, this.retained)
        }
        for (const [p, params] of candidates) {
            const fx = this.effects.get(p as Sprite)
            const signature = this.signatures.get(p)
            const { radius, intensity } = fx ? emission(params, this.clock - fx.start) : heroLight
            let lamp = this.lamps.get(p)
            if (!lamp) {
                lamp = acquireDynamicLight(scene, p.x, p.y, radius, signature?.color ?? params.color, intensity, () => this.lamps.delete(p))
                if (!lamp) continue
                this.lamps.set(p, lamp)
            }
            lamp.setPosition(p.x, p.y)
            lamp.radius = Math.min(radius, training.sight)
            lamp.intensity = signature?.intensity ?? intensity
            let mask = sight.sources.get(p)
            if (!mask) {
                mask = this.mask(p)
                mask.update(p, lamp.radius)
            }
            this.sources.set(lamp, mask)
        }
        // Lights created by helpers outside FxSprite/Projectile can only occupy
        // remaining slots. They never update the party's exploration masks.
        if (budget) {
            for (const [light, mask] of this.auxiliary) {
                if (budget.owns(light)) continue
                this.pool.push(mask)
                this.auxiliary.delete(light)
            }
            for (const light of scene.lights.lights) {
                if (this.sources.size >= count) break
                if (this.sources.has(light) || !budget.owns(light)) continue
                for (const hero of sight.sources.keys()) {
                    if (!sight.sees(hero, light)) continue
                    let mask = this.auxiliary.get(light)
                    if (!mask) {
                        mask = this.pool.pop() ?? new DungeonOcclusion(sight.geo)
                        this.auxiliary.set(light, mask)
                    }
                    mask.update(light, Math.min(training.sight, light.radius))
                    this.sources.set(light, mask)
                    break
                }
            }
        }
        for (const o of scene.children.list)
            if ("pipeline" in o && (o as Sprite).pipeline?.name === "Light2D") (o as Sprite).setPipeline(pipeline)
        pipeline.atlas.sync(pipeline.gl, this.sources)
    }
    private mask(p: Point) {
        let mask = this.masks.get(p)
        if (!mask) this.masks.set(p, (mask = this.pool.pop() ?? new DungeonOcclusion(this.sight.geo)))
        return mask
    }
    dispose() {
        for (const l of this.lamps.values()) releaseDynamicLight(this.scene, l)
        this.sources.clear()
        this.retained.clear()
        this.lamps.clear()
        this.effects.clear()
        this.candidates.clear()
        this.masks.clear()
        this.auxiliary.clear()
        this.pool.length = this.eligible.length = 0
        if (this.pipeline) {
            this.pipeline.atlas?.dispose()
            this.pipeline.manager?.remove(key)
            this.pipeline.destroy()
            this.pipeline = undefined
        }
    }
}
