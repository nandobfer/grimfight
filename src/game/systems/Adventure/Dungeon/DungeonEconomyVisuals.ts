import type { Game } from "../../../scenes/Game"
import {resolveTheme} from "../../Arena/ArenaThemeRegistry"
import { ItemRegistry } from "../../Items/ItemRegistry"
import { AdventureHealthPotion as Potion } from '../Economy/AdventureHealthPotion'
import { freeSpawn } from "../AdventureGeometry"
import type { Interactive } from "../AdventureInteraction"
import type { Point } from "../AdventureTypes"
import type { Ground, Market } from "../Economy/AdventureEconomy"
import type { DungeonVisibility } from "./DungeonVisibility"
import type { economyLayout } from "./DungeonEconomyLayout"
import { tile } from "./DungeonGenerator"
import { adventureLootVisuals } from "../../../fx/visual/EffectVisualRegistry"

export class DungeonObject implements Interactive {
    onPlacement?:()=>void
    onLoot?: (visible:boolean)=>void
    get verb(): 'Coletar' | 'Negociar' | 'Abrir' {
        return this.drop ? 'Coletar' : this.key === 'shop' ? 'Negociar' : 'Abrir'
    }
    readonly bounds
    readonly label: string
    readonly x: number
    readonly y: number
    private base: Phaser.GameObjects.Image
    private image: Phaser.GameObjects.Image | Phaser.GameObjects.Text
    private loop?: { names: string[]; fps: number; scale: number }
    private elapsed = -1
    readonly treasure:boolean
    private gem?:Phaser.GameObjects.Graphics
    private piece?: ReturnType<typeof resolveTheme>['interactives']['shop'|'chest']
    get open() {
        return this.elapsed >= 0
    }
    constructor(
        scene: Game,
        readonly id: number,
        readonly key: string,
        p: Point,
        readonly drop: Ground | undefined,
        private use: (key: string) => void,
    ) {
        const { x, y } = p
        this.x = x
        this.y = y
        const shop = key === "shop"
        this.treasure='source' in p && p.source==='treasure'
        const size = drop ? 34 : shop ? 96 : 58
        this.bounds = { x: x - size / 2, y: y - size / 2, width: size, height: size }
        if (drop) {
            const visual =
                drop.kind === "gold"
                    ? adventureLootVisuals.pile
                    : ItemRegistry.isComponent(drop.item)
                      ? adventureLootVisuals.silver
                      : adventureLootVisuals.gold
            const { names, clip, meta } = visual.atlas(scene.textures)
            this.loop = { names, fps: clip.fps, scale: 1 / meta.resolution }
            this.base = scene.add.image(x, y, visual.textureKey, names[0]).setOrigin(meta.anchor.x, meta.anchor.y).setVisible(false)
            if (drop.kind === "gold") {
                this.label = `Coletar ${drop.amount} ouro`
                this.image = scene.add
                    .text(x, y + 11, `${drop.amount}`, { fontSize: "14px", color: "#ffdf74", stroke: "#231223", strokeThickness: 3 })
                    .setOrigin(0.5, 0)
            } else {
                const potion = drop.item.key === Potion.key
                if (potion) this.base.setTint(0xff425a)
                this.label = "Coletar " + (potion ? Potion.name : ItemRegistry.describe(drop.item.key).name)
                this.image = scene.add.image(x, y, "item-" + drop.item.key).setDisplaySize(32, 32)
            }
            this.image.setVisible(false)
        } else {
            this.label = shop ? "Negociar" : this.treasure?'Abrir baú de tesouro':"Abrir baú"
            if(this.treasure){
                const diamond=[{x:0,y:-11},{x:9,y:0},{x:0,y:11},{x:-9,y:0}]
                this.gem=scene.add.graphics().setPosition(x,y-21).setDepth(-0.6).setVisible(false)
                    .lineStyle(6,0x481d20).strokePoints(diamond,true).fillStyle(0x13d9c7).fillPoints(diamond,true)
                    .lineStyle(3,0xffcc49).strokePoints(diamond,true).fillStyle(0xffffdc).fillTriangle(0,-8,-5,0,0,-2)
            }
            const dungeon=resolveTheme(scene.appearance)
            const piece = (this.piece = shop ? dungeon.interactives.shop : dungeon.interactives.chest)
            const { pivot } = piece
            const layer = (frame: string) =>
                scene.add
                    .image(x, y, dungeon.id, frame)
                    .setOrigin(pivot.x / piece.size, pivot.y / piece.size)
                    .setDisplaySize(size, size)
                    .setPipeline("Light2D")
            this.base = layer(piece.base)
            this.image = layer(piece.idle[0])
        }
        this.base.setDepth(-0.8).setVisible(false)
        this.image.setDepth(-0.7).setVisible(false)
    }
    available() {
        return !this.open
    }
    activate() {
        this.use(this.key)
    }
    reveal(open: boolean, instant: boolean) {
        if (open && !this.open) this.elapsed = instant ? 1000 : 0
    }
    draw(visible: boolean, near: boolean, time: number, delta: number) {
        if (this.open) this.elapsed += delta
        this.base.setVisible(visible)
        this.image.setVisible(visible)
        if(this.onLoot){
            const present=this.onLoot
            this.onLoot=undefined
            present(visible)
        }
        if(this.onPlacement){
            const present=this.onPlacement
            this.onPlacement=undefined
            if(visible) present()
        }
        this.gem?.setVisible(visible).setScale(near&&!this.open?1.2:1).setAlpha(this.open ? 0.45 : 1)
        const p = this.piece
        if (!visible) return
        if (this.loop) {
            const { names, fps, scale } = this.loop
            const frame = names[(Math.floor((time * fps) / 1000) + this.id) % names.length]
            if (this.base.frame.name !== frame) this.base.setFrame(frame)
            this.base.setScale(scale * (near ? 1.12 : 1))
            if (this.drop?.kind === "item") this.image.setDisplaySize(near ? 37 : 32, near ? 37 : 32)
            return
        }
        if (p && "setFrame" in this.image) {
            const frames = near ? p.active : p.idle
            const frame =
                this.key === "shop" ? Math.floor(time / 145) % frames.length : Math.min(frames.length - 1, Math.floor(Math.max(0, this.elapsed) / 90))
            if (this.image.frame.name !== frames[frame]) this.image.setFrame(frames[frame])
            this.image.setTint(this.open ? 0x999099 : this.treasure?0xffc445:near ? 0xffe398 : 0xffffff)
        }
    }
    destroy() {
        this.onLoot=undefined
        this.onPlacement=undefined
        this.base.destroy()
        this.gem?.destroy()
        this.image.destroy()
    }
}
export class DungeonEconomyVisuals {
    readonly objects = new Map<string, DungeonObject>()
    private serial = 1000
    constructor(
        private scene: Game,
        private sight: DungeonVisibility,
        layout: ReturnType<typeof economyLayout>,
        private use: (key: string) => void,
    ) {
        this.add("shop", layout.shop)
        for (const c of layout.chests) this.add(c.id, c)
    }
    private add(key: string, p: Point, drop?: Ground) {
        const o = new DungeonObject(this.scene, ++this.serial, key, p, drop, this.use)
        this.objects.set(key, o)
        this.sight.geo.interaction.elements.push(o)
    }
    sync(m: Market, instant = false) {
        const elements = this.sight.geo.interaction.elements
        for (const [key, o] of this.objects) {
            if(instant){
                o.onPlacement=undefined
                o.onLoot=undefined
            }
            if (o.drop && !m.ground.some((d) => d.id === key)) {
                elements.splice(elements.indexOf(o), 1)
                this.objects.delete(key)
                o.destroy()
            } else o.reveal(m.opened.includes(key), instant)
        }
        for (const d of m.ground) if (!this.objects.has(d.id)) this.add(d.id, d, d)
    }
    nearby = (u: Point, id: string) => {
        const o = this.objects.get(id)
        return !!o && this.sight.sees(u, o) && this.sight.geo.interaction.eligible(u, o)
    }
    place = (p: Point, ground: Ground[]) => {
        const { geo } = this.sight
        for (let radius = 44; radius <= tile * 4; radius += 40)
            for (let j = 0; j < Math.floor(radius / 7); j++) {
                const angle = (j * 2 * Math.PI) / Math.floor(radius / 7) + Math.PI / 2
                const x = p.x + radius * Math.cos(angle),
                    y = p.y + radius * Math.sin(angle)
                if (ground.some((d) => Math.hypot(x - d.x, y - d.y) < 38) || !this.sight.sees(p, { x, y })) continue
                if ([...this.objects.values()].some((o) => !o.drop && Math.hypot(o.x - x, o.y - y) < o.bounds.width / 2 + 19)) continue
                if (freeSpawn({ x: x - 18, y: y - 18, width: 36, height: 36 }, geo.floor, geo.walls)) return { x, y }
            }
    }
    draw(party: Point[]) {
        const clock = this.scene.combatClock
        for (const o of this.objects.values())
            o.draw(
                party.some((p) => this.sight.sees(p, o)),
                this.sight.geo.interaction.near === o,
                clock.nowMs,
                clock.frameDeltaMs,
            )
    }
    dispose() {
        const elements = this.sight.geo.interaction.elements
        for (const o of this.objects.values()) {
            const index = elements.indexOf(o)
            if (index >= 0) elements.splice(index, 1)
            o.destroy()
        }
        this.objects.clear()
    }
}
