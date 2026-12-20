import type { Game } from "../../../scenes/Game"
import { dungeon } from "../../Arena/themes/DarkDungeon"
import { ItemRegistry } from "../../Items/ItemRegistry"
import { freeSpawn } from "../AdventureGeometry"
import type { Interactive } from "../AdventureInteraction"
import type { Point } from "../AdventureTypes"
import type { Ground, Market } from "../Economy/AdventureEconomy"
import type { DungeonVisibility } from "./DungeonVisibility"
import type { economyLayout } from "./DungeonEconomyLayout"
import { tile } from "./DungeonGenerator"

export class DungeonObject implements Interactive {
    readonly bounds
    readonly label: string
    readonly x: number
    readonly y: number
    private base: Phaser.GameObjects.Image | Phaser.GameObjects.Rectangle
    private image: Phaser.GameObjects.Image
    private elapsed = -1
    private piece?: typeof dungeon.interactives.shop | typeof dungeon.interactives.chest
    get open() {
        return this.elapsed >= 0
    }
    constructor(
        scene: Game,
        readonly id: number,
        readonly key: string,
        p: Point,
        readonly item: string | undefined,
        private use: (key: string) => void,
    ) {
        const { x, y } = p
        this.x = x
        this.y = y
        const shop = key === "shop"
        const size = item ? 34 : shop ? 96 : 58
        this.bounds = { x: x - size / 2, y: y - size / 2, width: size, height: size }
        if (item) {
            this.label = "Coletar " + ItemRegistry.describe(item).name
            this.base = scene.add
                .rectangle(x, y, size, size, 0x120b14, 0.9)
                .setStrokeStyle(2, ItemRegistry.components().includes(item) ? 0xc3af92 : 0xf5bc49)
            this.image = scene.add.image(x, y, "item-" + item).setDisplaySize(32, 32)
        } else {
            this.label = shop ? "Negociar" : "Abrir baú"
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
        this.base.setDepth(-0.8)
        this.image.setDepth(-0.7)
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
        const p = this.piece
        if (!visible) return
        if (p) {
            const frames = near ? p.active : p.idle
            const frame =
                this.key === "shop" ? Math.floor(time / 145) % frames.length : Math.min(frames.length - 1, Math.floor(Math.max(0, this.elapsed) / 90))
            if (this.image.frame.name !== frames[frame]) this.image.setFrame(frames[frame])
            this.image.setTint(this.open ? 0x999099 : near ? 0xffe398 : 0xffffff)
        }
        this.base.setScale((this.bounds.width / this.base.width) * (near && this.item ? 1.12 : 1))
    }
    destroy() {
        this.base.destroy()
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
    private add(key: string, p: Point, item?: string) {
        const o = new DungeonObject(this.scene, ++this.serial, key, p, item, this.use)
        this.objects.set(key, o)
        this.sight.geo.interaction.elements.push(o)
    }
    sync(m: Market, instant = false) {
        const elements = this.sight.geo.interaction.elements
        for (const [key, o] of this.objects) {
            if (o.item && !m.ground.some((d) => d.id === key)) {
                elements.splice(elements.indexOf(o), 1)
                this.objects.delete(key)
                o.destroy()
            } else o.reveal(m.opened.includes(key), instant)
        }
        for (const d of m.ground) if (!this.objects.has(d.id)) this.add(d.id, d, d.item.key)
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
                if ([...this.objects.values()].some((o) => !o.item && Math.hypot(o.x - x, o.y - y) < o.bounds.width / 2 + 19)) continue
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
