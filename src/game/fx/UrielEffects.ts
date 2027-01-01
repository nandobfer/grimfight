import type { Uriel } from "../creature/classes/Uriel"
import { heatPeriod, sealPeriod, slamMs, type SolarArea, type SolarState } from "../creature/classes/UrielRules"
import { UrielLighting } from "./UrielLighting"
import { combatNow } from "../systems/CombatClock"
import { tile } from "../systems/Adventure/Dungeon/DungeonGenerator"
import { urielVisuals as visuals } from "./visual/EffectVisualRegistry"

type Sprite = Phaser.GameObjects.Sprite
type Key = keyof typeof visuals
export type Dissolution = Pick<SolarArea, "id" | "x" | "y" | "radius" | "elapsed">
/** Both authority and guests sample the same atlas from the simulation snapshot. */
export class UrielEffects {
    private readonly sprites = new Map<string, Sprite>()
    private readonly frames = new Map<Key, ReturnType<typeof visuals.heat.atlas>>()
    private readonly used = new Set<string>()
    private readonly endings = new Map<Sprite, { area: Dissolution; start: number }>()
    readonly lighting: UrielLighting
    constructor(private readonly hero: Uriel) {
        this.lighting = new UrielLighting(hero)
    }
    private get cell() {
        return this.hero.control || this.hero.scene.isAdventureReplica ? tile : this.hero.scene.grid.cellW
    }
    private sample(key: Key, elapsed: number, x: number, y: number, depth: number, id: string = key) {
        this.used.add(id)
        const visual = visuals[key],
            scene = this.hero.scene
        let sprite = this.sprites.get(id)
        if (!sprite) {
            sprite = scene.add.sprite(x, y, visual.textureKey, visual.firstFrame)
            this.sprites.set(id, sprite)
            if (!this.frames.has(key)) this.frames.set(key, visual.atlas(scene.textures))
        }
        const { clip, names } = this.frames.get(key)!
        const n = Math.floor((elapsed * clip.fps) / 1000)
        sprite.setFrame(names[clip.loop ? n % clip.count : Math.min(n, clip.count - 1)])
        sprite.setPosition(x, y).setDepth(depth)
        return sprite
    }
    private size(sprite: Sprite, r: number) {
        const u = this.hero,
            grid = u.scene.grid,
            world = u.control || u.scene.isAdventureReplica
        sprite.setScale((r * (world ? tile : grid.cellW)) / 56, (r * (world ? tile : grid.cellH)) / 56)
    }
    private floor(a: Dissolution) {
        const u = this.hero
        return u.control || u.scene.isAdventureReplica ? a.y / tile : (u.scene.grid.worldToCell(a.x, a.y)?.row ?? u.depth)
    }
    hideAura() {
        this.lighting.hide()
        for (const k of ["heat", "wings", "pillar"]) {
            this.sprites.get(k)?.destroy()
            this.sprites.delete(k)
        }
    }
    sync(state: SolarState, occupants: number) {
        const u = this.hero
        this.used.clear()
        const occupancy = occupants / (occupants + 3)
        this.lighting.sync(state, occupancy, this.cell)
        if (u.active && u.health > 0 && u.visible) {
            const pulse = Math.max(0, 1 - (3 * state.heat) / heatPeriod)
            this.size(
                this.sample("heat", (state.heat * 800) / heatPeriod, u.x, u.y, u.depth - 2).setAlpha(0.48 + 0.26 * occupancy + 0.26 * pulse),
                u.radius,
            )
            this.sample("wings", state.heat, u.x, u.y - 16 * u.scale, u.depth + 1)
                .setScale(0.5 * u.scale)
                .setAlpha(0.36 + 0.4 * occupancy + (0.24 * (state.cast?.elapsed ?? 0)) / slamMs)
        }
        const a = state.cast
        if (a) this.sample("pillar", (a.elapsed * 800) / slamMs, a.x, a.y - 90, u.depth + 2).setScale(0.8, 1.6)
        for (const s of state.seals) {
            const depth = this.floor(s)
            const seal = this.sample("seal", s.elapsed, s.x, s.y, Math.max(-0.3, depth - 3), `seal${s.id}`)
            this.size(seal.setAlpha(0.64 + 0.28 * Math.max(0, 1 - (4 * (s.elapsed % sealPeriod)) / sealPeriod)), s.radius)
            this.lighting.area(seal, s.radius * this.cell, s.elapsed)
            if (s.elapsed < 800)
                this.size(this.sample("wave", s.elapsed, s.x, s.y, Math.max(-0.2, depth - 2), `wave${s.id}`).setAlpha(0.44), s.radius)
        }
        for (const [sprite, { area }] of this.endings)
            this.lighting.area(sprite, area.radius * this.cell, 0, 1 - (sprite.anims.currentFrame?.progress ?? 0))
        for (const [id, sprite] of this.sprites)
            if (!this.used.has(id)) {
                sprite.destroy()
                this.sprites.delete(id)
            }
    }
    captureDissolutions() {
        if (!this.endings.size) return
        const now = combatNow(this.hero.scene)
        const { clip } = visuals.end.atlas(this.hero.scene.textures)
        const rows: Dissolution[] = []
        for (const {
            area: { id, x, y, radius },
            start,
        } of this.endings.values()) {
            const elapsed = now - start
            if (elapsed >= 0 && elapsed * clip.fps < 1000 * clip.count) rows.push({ id, x, y, radius, elapsed })
        }
        return rows
    }
    end(a: Dissolution, age = 0) {
        const visual = visuals.end
        const { clip } = visual.atlas(this.hero.scene.textures)
        const startFrame = Math.floor((age * clip.fps) / 1000)
        if (startFrame >= clip.count) return
        const id = `seal${a.id}`
        const sprite = this.sprites.get(id) ?? this.hero.scene.add.sprite(a.x, a.y, visual.textureKey, visual.firstFrame)
        this.sprites.delete(id)
        this.endings.set(sprite, { area: a, start: combatNow(this.hero.scene) - age })
        sprite.setAlpha(1)
        const key = visual.createAnimation(sprite)
        this.size(sprite, a.radius)
        sprite.setDepth(this.floor(a) - 2)
        sprite.once("animationcomplete", () => sprite.destroy())
        sprite.once("destroy", () => this.endings.delete(sprite))
        sprite.play({ key, startFrame })
        if (age > 0) sprite.anims.accumulator = age - (startFrame * 1000) / clip.fps
    }
    dispose() {
        for (const s of this.sprites.values()) s.destroy()
        for (const s of this.endings.keys()) s.destroy()
        this.lighting.dispose()
        this.sprites.clear()
        this.endings.clear()
    }
}
