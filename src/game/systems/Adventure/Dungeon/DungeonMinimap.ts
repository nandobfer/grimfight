import type { Game } from "../../../scenes/Game"
import type { Creature } from "../../../creature/Creature"
import { tile } from "./DungeonGenerator"
import type { DungeonVisibility } from "./DungeonVisibility"
import { floorPath } from "./DungeonFog"
import { hudLayout, mapAlpha, mapFit } from "../AdventureHudLayout"

const w = 180,
    h = 150,
    scale = 6
export const offset = (p: number, total: number, span: number) =>
    Math.round(Math.min(total * scale - span, Math.max(0, (p / tile) * scale - span / 2)))
export class DungeonMinimap {
    expanded = false
    private markers: Phaser.GameObjects.Graphics
    private large: Phaser.Textures.CanvasTexture
    private full: Phaser.GameObjects.Image
    private painted = -1
    objects?: Map<string, import("./DungeonEconomyVisuals").DungeonObject>
    private image: Phaser.GameObjects.Image
    private texture: Phaser.Textures.CanvasTexture
    private terrain = document.createElement("canvas")
    private revision = -1
    constructor(
        private scene: Game,
        private sight: DungeonVisibility,
    ) {
        this.texture = scene.textures.createCanvas("adventure-map", w, h)!
        this.image = scene.add.image(0, 0, this.texture.key).setOrigin(1, 0).setScrollFactor(0).setDepth(15000)
        this.terrain.width = sight.geo.map.width * scale
        this.terrain.height = sight.geo.map.height * scale
        this.large = scene.textures.createCanvas("adventure-floor", this.terrain.width, this.terrain.height)!
        this.full = scene.add.image(0, 0, this.large.key).setOrigin(0).setScrollFactor(0).setDepth(80001).setVisible(false)
        this.markers = scene.add.graphics().setDepth(80002).setScrollFactor(0)
    }
    recruit?: import("./DungeonRecruit").DungeonRecruit
    sync(hero: Creature, playing: boolean, party?: readonly Creature[], battle = false) {
        this.image.setVisible(playing && !this.expanded)
        this.full.setVisible(playing && this.expanded)
        this.markers.clear()
        if (!playing) return
        const { texture, sight, scene } = this,
            ctx = texture.context,
            c = scene.camera,
            map = sight.geo.map
        const r = hudLayout(c.width, c.height, battle).map
        this.image
            .setPosition(c.width / 2 + (r.x + r.width - c.width / 2) / c.zoom, c.height / 2 + (r.y - c.height / 2) / c.zoom)
            .setScale(r.width / w / c.zoom)
            .setAlpha(mapAlpha(battle))
        const zoom = party ? Math.min(w / this.terrain.width, h / this.terrain.height) : 1
        const left = party ? 0 : offset(hero.x, map.width, w),
            top = party ? 0 : offset(hero.y, map.height, h)
        if (this.revision !== sight.revision) {
            const base = this.terrain.getContext("2d")!
            base.fillStyle = "#655c60"
            base.beginPath()
            for (const k of sight.changes) {
                const x = (k % map.width) * scale,
                    y = Math.floor(k / map.width) * scale
                base.clearRect(x, y, scale, scale)
                floorPath(base, map.cells[k] ? sight.floorMemory : sight.faceMemory, k, x, y, scale)
            }
            base.fill()
            sight.changes.length = 0
            this.revision = sight.revision
        }
        if (this.expanded) return this.drawFloor(hero, party)
        ctx.clearRect(0, 0, w, h)
        ctx.fillStyle = "#0c0911ed"
        ctx.fillRect(0, 0, w, h)
        ctx.save()
        ctx.beginPath()
        ctx.rect(4, 4, w - 8, h - 8)
        ctx.clip()
        if (party) {
            ctx.translate((w - this.terrain.width * zoom) / 2, (h - this.terrain.height * zoom) / 2)
            ctx.scale(zoom, zoom)
        }
        ctx.translate(-left, -top)
        ctx.drawImage(this.terrain, 0, 0)
        ctx.fillStyle = "#b5a590"
        ctx.beginPath()
        for (const k of sight.visibleFloors)
            floorPath(ctx, sight.floorView, k, (k % map.width) * scale, Math.floor(k / map.width) * scale, scale)
        ctx.fill()
        for (const d of sight.geo.doors) {
            const b = d.bounds
            ctx.fillStyle = d.open ? "#75e1c0" : "#ed893d"
            for (let y = b.y / tile; y < (b.y + b.height) / tile; y++)
                for (let x = b.x / tile; x < (b.x + b.width) / tile; x++)
                    if (sight.explored[y * map.width + x]) {
                        const inset = d.open ? 2 : 0
                        ctx.fillRect(x * scale + inset, y * scale + inset, scale - inset * 2, scale - inset * 2)
                    }
        }
        const recruit = this.recruit
        if (recruit?.available() && sight.explored[Math.floor(recruit.y / tile) * map.width + Math.floor(recruit.x / tile)]) {
            ctx.fillStyle = "#79ffbf"
            ctx.beginPath()
            ctx.arc((recruit.x / tile) * scale, (recruit.y / tile) * scale, 5 / zoom, 0, 2 * Math.PI)
            ctx.fill()
        }
        if (this.objects)
            for (const o of this.objects.values()) {
                if (o.drop || !sight.explored[Math.floor(o.y / tile) * map.width + Math.floor(o.x / tile)]) continue
                const shop = o.key === "shop",
                    r = (shop ? 4 : 3) / zoom
                ctx.fillStyle = shop ? "#71edbd" : o.open ? "#827982" : "#ffc04a"
                ctx.strokeStyle = "#28152a"
                ctx.lineWidth = 1 / zoom
                if (o.treasure) {
                    ctx.save()
                    ctx.translate((o.x / tile) * scale, (o.y / tile) * scale)
                    ctx.rotate(Math.PI / 4)
                    ctx.fillStyle = o.open ? "#827982" : "#13d9c7"
                    ctx.strokeStyle = "#ffcc49"
                    ctx.fillRect(-r, -r, 2 * r, 2 * r)
                    ctx.strokeRect(-r, -r, 2 * r, 2 * r)
                    ctx.restore()
                    continue
                }
                ctx.fillRect((o.x / tile) * scale - r, (o.y / tile) * scale - r, r * 2, r * 2)
                ctx.strokeRect((o.x / tile) * scale - r, (o.y / tile) * scale - r, r * 2, r * 2)
            }
        ctx.lineWidth = 1.5
        ctx.strokeStyle = "#251019"
        ctx.fillStyle = "#ff4c48"
        for (const u of scene.enemyTeam.getChildren())
            if (u.active && u.visible) {
                ctx.beginPath()
                ctx.arc((u.x / tile) * scale, (u.y / tile) * scale, 3 / zoom, 0, 2 * Math.PI)
                ctx.fill()
                ctx.stroke()
            }
        if (party)
            for (const ally of party)
                if (ally !== hero) {
                    ctx.fillStyle = "#60f3ff"
                    ctx.beginPath()
                    ctx.arc((ally.x / tile) * scale, (ally.y / tile) * scale, 4 / zoom, 0, Math.PI * 2)
                    ctx.fill()
                    ctx.stroke()
                }
        ctx.translate((hero.x / tile) * scale, (hero.y / tile) * scale)
        ctx.scale(1 / zoom, 1 / zoom)
        ctx.rotate({ right: 0, left: Math.PI, down: Math.PI / 2, up: -Math.PI / 2 }[hero.facing])
        ctx.beginPath()
        ctx.moveTo(8, 0)
        ctx.lineTo(-5, 5)
        ctx.lineTo(-3, 0)
        ctx.lineTo(-5, -5)
        ctx.closePath()
        ctx.fillStyle = "#ffda66"
        ctx.fill()
        ctx.stroke()
        ctx.restore()
        ctx.strokeStyle = "#9f7146"
        ctx.strokeRect(0.5, 0.5, w - 1, h - 1)
        ctx.strokeStyle = "#50392c"
        ctx.strokeRect(3.5, 3.5, w - 7, h - 7)
        texture.refresh()
    }
    private drawFloor(hero: Creature, party?: readonly Creature[]) {
        const { scene, sight, large, terrain } = this,
            c = scene.camera,
            map = sight.geo.map
        const f = mapFit(c.width, c.height, terrain.width, terrain.height),
            ox = (c.width / 2) * (1 - 1 / c.zoom),
            oy = (c.height / 2) * (1 - 1 / c.zoom)
        this.full.setPosition(ox + f.x / c.zoom, oy + f.y / c.zoom).setScale(f.scale / c.zoom)
        if (this.painted !== sight.revision) {
            const ctx = large.context
            ctx.clearRect(0, 0, terrain.width, terrain.height)
            ctx.drawImage(terrain, 0, 0)
            ctx.fillStyle = "#f0d8ac"
            ctx.beginPath()
            for (const k of sight.visibleFloors)
                floorPath(ctx, sight.floorView, k, (k % map.width) * scale, Math.floor(k / map.width) * scale, scale)
            ctx.fill()
            large.refresh()
            this.painted = sight.revision
        }
        const g = this.markers.setPosition(ox + f.x / c.zoom, oy + f.y / c.zoom).setScale(1 / c.zoom),
            s = (f.scale * scale) / tile
        const known = (x: number, y: number) => sight.explored[Math.floor(y / tile) * map.width + Math.floor(x / tile)]
        for (const d of sight.geo.doors) {
            const b = d.bounds
            for (let y = b.y; y < b.y + b.height; y += tile)
                for (let x = b.x; x < b.x + b.width; x += tile)
                    if (known(x, y))
                        g.fillStyle(d.open ? 0x75e1c0 : 0xed893d).fillRect(x * s, y * s, Math.max(2, tile * s), Math.max(2, tile * s))
        }
        if (this.objects)
            for (const o of this.objects.values())
                if (!o.drop && known(o.x, o.y))
                    g.fillStyle(o.key === "shop" ? 0x71edbd : o.open ? 0x827982 : 0xffc04a).fillRect(o.x * s - 4, o.y * s - 4, 8, 8)
        const a = this.recruit
        if (a?.available() && known(a.x, a.y)) g.fillStyle(0x79ffbf).fillCircle(a.x * s, a.y * s, 5)
        for (const u of scene.enemyTeam.getChildren()) if (u.active && u.visible) g.fillStyle(0xff4545).fillCircle(u.x * s, u.y * s, 4)
        for (const u of scene.playerTeam.getChildren())
            if (u !== hero && u.active && (party?.includes(u) || u.visible)) g.fillStyle(0x60f3ff).fillCircle(u.x * s, u.y * s, 4)
        g.save()
            .translateCanvas(hero.x * s, hero.y * s)
            .rotateCanvas({ right: 0, left: Math.PI, down: Math.PI / 2, up: -Math.PI / 2 }[hero.facing])
            .fillStyle(0xffda66)
            .fillTriangle(10, 0, -6, -6, -6, 6)
            .restore()
    }
    dispose() {
        this.full.destroy()
        this.markers.destroy()
        this.scene.textures.remove(this.large.key)
        this.image.destroy()
        this.scene.textures.remove(this.texture.key)
    }
}
