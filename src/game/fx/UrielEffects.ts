import type { Uriel } from "../creature/classes/Uriel"
import { slamMs, type SolarArea, type SolarState } from "../creature/classes/UrielRules"
import { tile } from "../systems/Adventure/Dungeon/DungeonGenerator"
import { urielVisuals as visuals } from "./visual/EffectVisualRegistry"

type Sprite = Phaser.GameObjects.Sprite
type Key = keyof typeof visuals
/** Both authority and guests sample the same atlas from the simulation snapshot. */
export class UrielEffects {
    private readonly sprites = new Map<string, Sprite>()
    private readonly frames = new Map<Key, ReturnType<typeof visuals.heat.atlas>>()
    private readonly used = new Set<string>()
    private readonly endings = new Set<Sprite>()
    constructor(private readonly hero: Uriel) {}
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
    private floor(a: SolarArea) {
        const u = this.hero
        return u.control || u.scene.isAdventureReplica ? a.y / tile : (u.scene.grid.worldToCell(a.x, a.y)?.row ?? u.depth)
    }
    hideAura() {
        for (const k of ["heat", "wings", "pillar"]) {
            this.sprites.get(k)?.destroy()
            this.sprites.delete(k)
        }
    }
    sync(state: SolarState, occupants: number) {
        const u = this.hero
        this.used.clear()
        if (u.active && u.health > 0 && u.visible) {
            this.size(this.sample("heat", state.heat, u.x, u.y, u.depth - 2), u.radius)
            this.sample("wings", state.heat, u.x, u.y - 16 * u.scale, u.depth + 1)
                .setScale(0.5 * u.scale)
                .setAlpha(0.12 + (0.65 * occupants) / (occupants + 3))
        }
        const a = state.cast
        if (a) this.sample("pillar", (a.elapsed * 800) / slamMs, a.x, a.y - 90, u.depth + 2).setScale(0.8, 1.6)
        for (const s of state.seals) {
            const depth = this.floor(s)
            this.size(this.sample("seal", s.elapsed, s.x, s.y, Math.max(-0.3, depth - 3), `seal${s.id}`).setAlpha(0.68), s.radius)
            if (s.elapsed < 800)
                this.size(this.sample("wave", s.elapsed, s.x, s.y, Math.max(-0.2, depth - 2), `wave${s.id}`).setAlpha(0.55), s.radius)
        }
        for (const [id, sprite] of this.sprites)
            if (!this.used.has(id)) {
                sprite.destroy()
                this.sprites.delete(id)
            }
    }
    end(a: SolarArea) {
        const visual = visuals.end
        const sprite = this.hero.scene.add.sprite(a.x, a.y, visual.textureKey, visual.firstFrame)
        this.endings.add(sprite)
        const key = visual.createAnimation(sprite)
        this.size(sprite, a.radius)
        sprite.setDepth(this.floor(a) - 2)
        sprite.once("animationcomplete", () => sprite.destroy())
        sprite.once("destroy", () => this.endings.delete(sprite))
        sprite.play(key)
    }
    dispose() {
        for (const s of this.sprites.values()) s.destroy()
        for (const s of this.endings) s.destroy()
        this.sprites.clear()
        this.endings.clear()
    }
}
