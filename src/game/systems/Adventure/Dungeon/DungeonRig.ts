import type { Game } from "../../../scenes/Game"
import { material } from "./DungeonComposition"
import { normalLayer, normalSource } from "./DungeonNormals"
import { ArenaAtmosphere } from "../../Arena/ArenaAtmosphere"
import { resolveTheme } from "../../Arena/ArenaThemeRegistry"
import type { Rect, Point } from "../AdventureTypes"
import { tile, type DungeonLayout } from "./DungeonGenerator"
import type { DungeonGeometry } from "./DungeonGeometry"

const block = 8 * tile,
    capacity = 16
type Chunk = { images: Phaser.GameObjects.Image[]; fx: ArenaAtmosphere; dispose(): void }

export class DungeonRig {
    private readonly atlas:string
    private readonly touch = globalThis.matchMedia?.("(any-pointer: coarse)").matches
    private chunks = new Map<string, Chunk>()
    private last = ""
    private sprites: Phaser.GameObjects.Image[]
    private hint: Phaser.GameObjects.Text
    private highlight: Phaser.GameObjects.Rectangle
    private profile?: object
    private skull?: Phaser.GameObjects.Image
    constructor(
        private scene: Game,
        private map: DungeonLayout,
        private geo: DungeonGeometry,
    ) {
        this.atlas=scene.appearance.theme+"-adventure"
        if(scene.appearance.theme==='dragons-lair') {
            const {x,y}=map.room('chefe')
            // Keep the entrance and stair clear, even with a north-facing gate.
            const side=map.free(x,y-5)?1:-1
            this.skull=scene.add.image((x+.5)*tile,(y+.5+side*4.38)*tile,'dragons-lair','dragonSkull')
                .setDisplaySize(174,75).setDepth(-.85).setPipeline('Light2D')
        }
        const doors = scene.textures.get(this.atlas),
            normal = normalSource(scene, this.atlas)
        if (normal && !doors.dataSource.length) doors.setDataSource(normal)
        this.sprites = geo.doors.map((d) =>
            scene.add
                .image(d.bounds.x, d.bounds.y, this.atlas, d.frame)
                .setDisplaySize(d.bounds.width, d.bounds.height)
                .setOrigin(0)
                .setPipeline("Light2D")
                .setDepth(-0.5),
        )
        this.highlight = scene.add.rectangle(0, 0, 1, 1, 0xffbd53, 0.16).setStrokeStyle(2, 0xffc46e).setDepth(-0.4).setVisible(false)
        this.hint = scene.add
            .text(0, 0, "", { font: "bold 14px Georgia", color: "#ffdc89", backgroundColor: "#170f14", padding: { x: 7, y: 4 } })
            .setOrigin(0.5, 1)
            .setDepth(12000)
            .setResolution(2)
            .setScale(0.5)
            .setVisible(false)
    }
    private compose(bx: number, by: number, key: string): Chunk {
        const { map, scene } = this,
            theme = resolveTheme(scene.appearance)
        const layers = [0, 1].map((i) => scene.textures.createCanvas(key + ":" + i, block, block)!)
        const normals = normalSource(scene, theme.id) ? layers.map(() => normalLayer(block)) : []
        const effects = []
        const sanctuary=theme.id!=='dark-dungeon'?theme:undefined
        const chamber=map.room('chefe')
        for (let j = 0; j < 8; j++)
            for (let i = 0; i < 8; i++) {
                const x = bx * 8 + i,
                    y = by * 8 + j,
                    free = map.free(x, y)
                const ctx = layers[free ? 0 : 1].context
                const { sides, stone, wear, crack, role, dust, mask } = material(map, x, y, theme.stones)
                const draw = (name: string, texture = theme.id) => {
                    const f = scene.textures.getFrame(texture, name)
                    const source = normalSource(scene, texture)
                    if (source)
                        normals[free ? 0 : 1]?.drawImage(
                            source,
                            f.cutX,
                            f.cutY,
                            f.cutWidth,
                            f.cutHeight,
                            i * tile,
                            j * tile,
                            tile,
                            tile,
                        )
                    ctx.drawImage(
                        f.source.image as HTMLImageElement,
                        f.cutX,
                        f.cutY,
                        f.cutWidth,
                        f.cutHeight,
                        i * tile,
                        j * tile,
                        tile,
                        tile,
                    )
                }
                if (stone) {
                    draw(stone)
                    if (theme.id==='dragons-lair' && crack) draw('claws',this.atlas)
                    if (theme.id==='dragons-lair' && sides.includes(false) && (x+y)%3!==0 &&
                        (Math.hypot(chamber.x-x,chamber.y-y)<6 || (map.treasure && Math.hypot(map.rooms[map.treasure.room].x-x,map.rooms[map.treasure.room].y-y)<6))) {
                        draw('hoard',this.atlas)
                        if((x+y)%2===0)effects.push({frame:'treasureGleam', phase:(map.art+x+y)&15,x:x*tile+20,y:y*tile,w:24,h:72})
                    }
                    if (map.bridges.has(y*map.width+x)) {
                        ctx.fillStyle = theme.id==='abyssal-void'?'#36166b66':'#3a17155c'
                        ctx.fillRect(i*tile,j*tile,tile,tile)
                        ctx.strokeStyle = theme.id==='abyssal-void'?'#9585ed':'#b97946'
                        ctx.strokeRect(i*tile+3,j*tile+3,tile-6,tile-6)
                    }
                    if (wear) draw("wear")
                    if (crack) draw(crack)
                    ctx.save()
                    ctx.translate(i * tile, j * tile)
                    for (const neighbor of sides) {
                        if (!neighbor) {
                            const shade = ctx.createLinearGradient(0, 0, 0, 44)
                            shade.addColorStop(0, "#00000ad9")
                            shade.addColorStop(1, "#00000800")
                            ctx.fillStyle = shade
                            ctx.fillRect(0, 0, tile, 44)
                        }
                        ctx.translate(tile, 0)
                        ctx.rotate(Math.PI / 2)
                    }
                    ctx.restore()
                    if (map.bridges.has(y*map.width+x)) {
                        for (const [side,index] of [x+y*map.width-map.width,x+y*map.width+1,x+y*map.width+map.width,x+y*map.width-1].entries()) {
                            if (!map.channels.has(index)) continue
                            ctx.save()
                            ctx.translate((i+.5)*tile,(j+.5)*tile)
                            ctx.rotate(side*Math.PI/2)
                            const glow = ctx.createLinearGradient(0,-tile/2,0,0)
                            glow.addColorStop(0,theme.id==='abyssal-void'?'#5efbff99':'#ff631877')
                            glow.addColorStop(1,theme.id==='abyssal-void'?'#9100ff00':'#ff4f0000')
                            ctx.fillStyle=glow
                            ctx.fillRect(-tile/2,-tile/2,tile,tile/2)
                            ctx.restore()
                        }
                    }
                    if (role && role !== "sala") draw(role, this.atlas)
                    if (dust) effects.push(dust)
                    if(sanctuary && 'crownLight' in sanctuary && sanctuary.crownLight && x===chamber.x && y===chamber.y-4){
                        effects.push({frame:sanctuary.crownLight,phase:map.art&15,x:(x-1)*tile,y:y*tile,w:3*tile,h:tile})
                    }
                } else {
                    ctx.fillStyle = "#08070b"
                    ctx.fillRect(i * tile, j * tile, tile, tile)
                    if (mask && map.channels.has(y*map.width+x)) {
                        const horizontal = map.horizontalChannels.has(y*map.width+x)
                        ctx.save()
                        if (horizontal) {
                            ctx.translate((i+j+1)*tile,(j-i)*tile)
                            ctx.rotate(Math.PI/2)
                        }
                        if (theme.id==='abyssal-void') draw('starfield')
                        draw(theme.id==='abyssal-void'?'voidCurrent0':'lava0')
                        ctx.restore()
                        effects.push({frame:theme.id==='abyssal-void'?'voidCurrent':'lava',wall:true,horizontal, phase:(map.art+x+y)&15,x:x*tile,y:y*tile,w:tile,h:tile})
                    } else if (mask) {
                        draw("wall" + mask, this.atlas)
                        if(sanctuary){
                            if (sanctuary.id==='celestial-temple' && mask===4 && (x+y)%4===2) {
                                draw('skyGallery')
                                effects.push({frame:'clouds',wall:true,phase:(map.art+x)&15,x:x*tile,y:y*tile,w:tile,h:tile})
                            }
                            if(sanctuary.id==='necropolis' && mask===4 && (x+y)%3===1){
                                draw('soulNiche')
                                effects.push({frame:'souls',wall:true,phase:(map.art+x+y)&15,x:x*tile,y:y*tile,w:tile,h:tile})
                            }
                            if(mask===15 && sanctuary.column)draw(sanctuary.column)
                            else if(mask===4 && (x+y)%3===0 && sanctuary.garland)draw(sanctuary.garland)
                            if(!this.skull && y===chamber.y-5 && x===chamber.x && sanctuary.crown)draw(sanctuary.crown)
                        }
                    }
                    else
                        for (const [dx, dy, frame] of [
                            [1, 1, "nw"],
                            [-1, 1, "ne"],
                            [1, -1, "sw"],
                            [-1, -1, "se"],
                        ] as const)
                            if (map.free(x + dx, y + dy)) draw(frame)
                }
            }
        const images = layers.map((t, i) => {
            t.refresh()
            if (normals[i]) {
                t.setDataSource(normals[i].canvas)
                t.setFilter(1)
            }
            return scene.add
                .image(bx * block, by * block, t.key)
                .setOrigin(0)
                .setDepth(i ? -1 : -2)
                .setPipeline("Light2D")
        })
        const fx = new ArenaAtmosphere(scene, { theme, effects })
        return {
            images,
            fx,
            dispose() {
                fx.dispose()
                images.forEach((o) => o.destroy())
                layers.forEach((t) => scene.textures.remove(t.key))
            },
        }
    }
    // Copy only baked terrain; creatures, atmosphere and lights never enter the memory layer.
    recall(ctx: CanvasRenderingContext2D, x: number, y: number, dx: number, dy: number, size: number) {
        const door = this.geo.closedDoorAt(y * this.map.width + x)
        if (door) {
            const r = door.bounds,
                px = x * tile - r.x,
                py = y * tile - r.y
            const frame = this.scene.textures.getFrame(this.atlas, door.frame.replace(/\d/, "0"))
            const sx = frame.cutWidth / r.width,
                sy = frame.cutHeight / r.height
            ctx.drawImage(
                frame.source.image as HTMLImageElement,
                frame.cutX + px * sx,
                frame.cutY + py * sy,
                tile * sx,
                tile * sy,
                dx,
                dy,
                size,
                size,
            )
            return
        }
        const chunk = this.chunks.get(`dungeon:${Math.floor(x / 8)}:${Math.floor(y / 8)}`)
        if (!chunk) return
        const frame = chunk.images[this.map.free(x, y) ? 0 : 1].frame
        ctx.drawImage(frame.source.image as HTMLCanvasElement, (x % 8) * tile, (y % 8) * tile, tile, tile, dx, dy, size, size)
    }
    update(view: Rect, hero: Point) {
        const left = Math.floor((view.x - 128) / block),
            top = Math.floor((view.y - 128) / block),
            right = Math.floor((view.x + view.width + 128) / block),
            bottom = Math.floor((view.y + view.height + 128) / block)
        const x0 = Math.floor(view.x / block),
            y0 = Math.floor(view.y / block),
            x1 = Math.ceil((view.x + view.width) / block),
            y1 = Math.ceil((view.y + view.height) / block)
        const region = [left, top, right, bottom, x0, y0, x1, y1].join(":")
        if (this.last !== region || this.profile !== this.scene.graphicsQuality?.profile) {
            this.profile = this.scene.graphicsQuality?.profile
            this.last = region
            const active = new Map<string, [number, number]>()
            const margin = new Map<string, [number, number]>()
            for (let j = Math.max(0, top); j <= bottom && j * 8 < this.map.height; j++)
                for (let i = Math.max(0, left); i <= right && i * 8 < this.map.width; i++) {
                    const visible = i >= x0 && i < x1 && j >= y0 && j < y1
                    const group = visible ? active : margin
                    group.set(`dungeon:${i}:${j}`, [i, j])
                }
            for (const [key, coords] of margin) {
                if (active.size >= capacity) break
                active.set(key, coords)
            }
            // Reserve space before composing either texture of a new region.
            let required = this.chunks.size
            for (const key of active.keys()) if (!this.chunks.has(key)) required++
            for (const [key, chunk] of this.chunks) {
                if (active.has(key)) continue
                if (required > capacity) {
                    chunk.dispose()
                    this.chunks.delete(key)
                    required--
                } else {
                    chunk.images.forEach((o) => o.setVisible(false))
                    chunk.fx.hide()
                }
            }
            for (const [key, [i, j]] of active) {
                const chunk = this.chunks.get(key) ?? this.compose(i, j, key)
                this.chunks.delete(key)
                this.chunks.set(key, chunk)
                chunk.images.forEach((o) => o.setVisible(true))
                if (this.scene.graphicsQuality) chunk.fx.applyGraphicsProfile(this.scene.graphicsQuality.profile)
                else chunk.fx.hide()
            }
        }
        const { hovered, near } = this.geo.interaction
        this.sprites.forEach((sprite, i) => {
            const d = this.geo.doors[i]
            if (sprite.frame.name !== d.frame) sprite.setFrame(d.frame)
        })
        this.highlight.setVisible(!!hovered)
        if (hovered) {
            const { x, y, width, height } = hovered.bounds
            this.highlight.setPosition(x + width / 2, y + height / 2).setSize(width, height)
        }
        const cursor = hovered ? "pointer" : ""
        if (this.scene.game.canvas.style.cursor !== cursor) this.scene.game.canvas.style.cursor = cursor
        const target = hovered ?? near
        this.hint.setVisible(!!target)
        if (target) {
            const b = target.bounds
            const above = b.y - 10
            const y = above < view.y + 28 || Math.abs(above - hero.y) < 58 ? b.y + b.height + 34 : above
            this.hint
                .setText(target === near ? (this.touch ? target.label : "E · " + target.label) : "Aproxime-se")
                .setPosition(
                    Math.max(view.x + 90, Math.min(view.x + view.width - 90, b.x + b.width / 2)),
                    Math.min(y, view.y + view.height - 8),
                )
        }
    }
    hide() {
        this.hint.setVisible(false)
        this.highlight.setVisible(false)
        this.scene.game.canvas.style.cursor = ""
    }
    dispose() {
        this.skull?.destroy()
        this.hint.destroy()
        this.highlight.destroy()
        this.sprites.forEach((s) => s.destroy())
        this.scene.game.canvas.style.cursor = ""
        for (const chunk of this.chunks.values()) chunk.dispose()
        this.chunks.clear()
    }
}
