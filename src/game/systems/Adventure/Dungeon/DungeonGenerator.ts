import { galleryOffset, rock } from './DragonsLairLayout'
import { dungeons } from "./DungeonThemeRegistry"
import { RNG } from "../../../tools/RNG"
import { hasDetour } from "./DungeonValidation"
import type { Point, Rect } from "../AdventureTypes"

import { reserveTreasure, type Treasure } from "./DungeonTreasure"
export const tile = 64
export const presets = {
    small: { label: "Pequena", width: 48, height: 36, cols: 4, rows: 3, min: 60, max: 84 },
    medium: { label: "Média", width: 72, height: 48, cols: 5, rows: 4, min: 96, max: 132 },
    large: { label: "Grande", width: 96, height: 72, cols: 6, rows: 5, min: 144, max: 192 },
}
export type Config = { size: keyof typeof presets; seed: number; floor: number; theme: keyof typeof dungeons }
export function valid(c: Config) {
    return (
        typeof c.theme === "string" &&
        Object.prototype.hasOwnProperty.call(dungeons, c.theme) &&
        Object.prototype.hasOwnProperty.call(presets, c.size) &&
        Number.isInteger(c.seed) &&
        c.seed >= 0 &&
        c.seed <= 0xffffffff &&
        Number.isSafeInteger(c.floor) &&
        c.floor > 0
    )
}
export type Role = "entrada" | "loja" | "tesouro" | "recrutamento" | "chefe" | "sala"
export type Room = Point & { id: number; role: Role; area: Rect }
export type Door = Rect & { id: number; gate: boolean }
export type Link = { a: number; b: number; path: Point[]; door?: Door }
export const world = ({ x, y }: Point) => ({ x: (x + 0.5) * tile, y: (y + 0.5) * tile })

// Room coordinates are cells. Door bounds and combat positions are in world pixels.
export class DungeonLayout {
    readonly horizontalChannels = new Set<number>()
    readonly channels = new Set<number>()
    readonly bridges = new Set<number>()
    treasure?: Treasure
    readonly cells: Uint8Array
    readonly doors: Door[] = []
    readonly links: Link[] = []
    readonly rooms: Room[] = []
    distance = 0
    constructor(
        readonly width: number,
        readonly height: number,
        readonly art: number,
    ) {
        this.cells = new Uint8Array(width * height)
    }
    room(role: Role) {
        return this.rooms.find((r) => r.role === role)!
    }
    free(x: number, y: number) {
        return x >= 0 && x < this.width && !!this.cells[y * this.width + x]
    }
    carve(x: number, y: number, w: number, h: number) {
        for (let j = y; j < y + h; j++) this.cells.fill(1, j * this.width + x, j * this.width + x + w)
    }
    // Four-connected flood: each visited cell admits a full tile-sized footprint.
    distances(sealed = false) {
        const { width: w, cells } = this,
            start = this.room("entrada")
        const d = new Int32Array(cells.length).fill(-1),
            queue = new Int32Array(cells.length)
        if (sealed) {
            const gate = this.doors.find((v) => v.gate)!
            for (let y = gate.y; y < gate.y + gate.height; y += tile)
                for (let x = gate.x; x < gate.x + gate.width; x += tile) d[(y / tile) * w + x / tile] = -2
        }
        d[(queue[0] = start.y * w + start.x)] = 0
        const offsets = [1, -1, w, -w]
        for (let i = 0, n = 1; i < n; i++) {
            const k = queue[i]
            for (const off of offsets)
                if (cells[k + off] && d[k + off] === -1) {
                    queue[n++] = k + off
                    d[k + off] = d[k] + 1
                }
        }
        return d
    }
}

type Edge = [number, number]
function network(cols: number, rows: number, rng: RNG, fallback: boolean) {
    const n = cols * rows,
        groups = Array.from({ length: n }, (_, i) => i)
    const edges: Edge[] = [],
        tree: Edge[] = [],
        spare: Edge[] = []
    for (let i = 0; i < n; i++) {
        if (i % cols) edges.push([i - 1, i])
        if (i >= cols) edges.push([i - cols, i])
    }
    while (edges.length) {
        const edge = edges.splice(fallback ? 0 : rng.int(edges.length), 1)[0],
            [a, b] = edge
        const from = groups[a],
            to = groups[b]
        if (from === to) spare.push(edge)
        else {
            tree.push(edge)
            for (let j = 0; j < n; j++) if (groups[j] === from) groups[j] = to
        }
    }
    tree.push(...spare.slice(0, Math.floor(n / 10)))
    return tree
}

function candidate(c: Config, seed: number, fallback: boolean) {
    const { cols, rows, width, height, min, max } = presets[c.size]
    const shape = new RNG(seed ^ 391),
        passages = new RNG(seed ^ 771),
        special = new RNG(seed ^ 998)
    const map = new DungeonLayout(width, height, seed ^ 8123)
    const edges = network(cols, rows, new RNG(seed), fallback)
    const neighbors = Array.from({ length: cols * rows }, () => [] as number[])
    for (const [a, b] of edges) {
        neighbors[a].push(b)
        neighbors[b].push(a)
    }
    // Choose distant endpoints. A degree-one boss room cannot be bypassed.
    let best = Infinity,
        boss = -1,
        entrance = -1
    const target = min + special.int(max - min)
    for (const [i, list] of neighbors.entries())
        if (list.length === 1) {
            const queue = [i],
                steps = new Map([[i, 0]])
            for (const j of queue) {
                const cost = steps.get(j)!
                for (const k of neighbors[j])
                    if (!steps.has(k)) {
                        steps.set(k, cost + (k % cols === j % cols ? height / rows : width / cols))
                        queue.push(k)
                    }
                if (cost < 40) continue
                const score = Math.abs(cost - 6 - target) + special.next() * 5
                if (score < best) {
                    best = score
                    boss = i
                    entrance = j
                }
            }
        }
    // The ordered tree has horizontal rows linked on the west, plus a loop
    // between the first two rows. Its eastern endpoints span the dungeon.
    if (fallback) {
        boss = neighbors.length - 1
        entrance = cols - 1
    }
    if (boss < 0) return
    const recruit = neighbors[boss][0]
    const lair = c.theme === 'dragons-lair'
    if (!hasDetour(neighbors, entrance, recruit)) return
    for (let id = 0; id < neighbors.length; id++) {
        const col = id % cols,
            row = Math.floor(id / cols)
        const x = Math.floor(((col + 0.5) * width) / cols),
            y = Math.floor(((row + 0.5) * height) / rows)
        const sky = c.theme === 'celestial-temple', abyss = c.theme === 'abyssal-void'
        const palace = c.theme === "infernal-throne", crypt = c.theme === "necropolis"
        const side = () => id === boss || palace || (sky && id%3 !== 0) || (lair && neighbors[id].length===1) ? 4 : sky ? 3 : crypt || abyss || lair ? 3 + shape.int(2) : 2 + shape.int(3)
        const nave = c.theme === "frozen-cathedral" && id !== boss
        const l = nave ? 4 : side(),
            r = nave ? 4 : side(),
            t = nave ? 3 : side(),
            b = nave ? 3 : side()
        const area = { x: x - l, y: y - t, width: l + r + 1, height: t + b + 1 }
        // A single cut per quadrant keeps the island monotone towards its centre.
        const cuts = abyss ? Array.from({length:4}, () => 5 + shape.int(3)) : []
        map.carve(area.x, area.y, area.width, area.height)
        if (c.theme !== "dark-dungeon" && id !== entrance && id !== recruit) {
            for (let j = -t; j <= b; j++)
                for (let i = -l; i <= r; i++) {
                    const dx = Math.abs(i),
                        dy = Math.abs(j)
                    if (dx < 2 || dy < 2) continue
                    const blocked = lair ? rock(i,j,id,id===boss) : sky ? (id === boss ? dx === 3 && dy === 3 :
                        id % 2 ? dx === 3 && dy === 2 : dy === 3 && dx === 2) :
                        abyss ? dx + dy >= (id === boss ? 7 : cuts[Number(i>0)+2*Number(j>0)]) : palace ? dx === 3 && dy === 3 :
                        crypt ? (id === boss ? dx + dy >= 7 :
                            (dx >= 3 && dy >= 3) || (dx === 2 && dy === 3 && id % 2 === 0) || (dy === 2 && dx === 3 && id % 2 !== 0)) :
                        c.theme === "frozen-cathedral"
                            ? dx === 3 && dy === (id === boss ? 3 : 2)
                            : dx + dy >= (id === boss ? 7 : 5 + shape.int(2)) || (dx === 3 && dy === 2 && id !== boss && shape.int(4) === 0)
                    if (blocked && abyss && id !== boss) map.channels.add((y+j)*width+x+i)
                    if (blocked) map.cells[(y + j) * width + x + i] = 0
                }
        }
        map.rooms.push({
            id,
            x,
            y,
            area,
            role: id === boss ? "chefe" : id === entrance ? "entrada" : id === recruit ? "recrutamento" : "sala",
        })
    }
    for (const [a, b] of edges) {
        const u = map.rooms[a],
            v = map.rooms[b],
            horizontal = u.y === v.y
        const mid = Math.floor(((horizontal ? u.x : u.y) + (horizontal ? v.x : v.y)) / 2)
        const gate = a === boss || b === boss,
            offset = gate || c.theme === 'celestial-temple' || c.theme === "frozen-cathedral" ? 0 : passages.int(3) - 1
        const line = (horizontal ? u.y : u.x) + offset
        const p = (along: number, across: number) => (horizontal ? { x: along, y: across } : { x: across, y: along })
        const start = horizontal ? u.x : u.y,
            end = horizontal ? v.x : v.y
        const link: Link = { a, b, path: [{ x: u.x, y: u.y }, p(start, line), p(end, line), { x: v.x, y: v.y }] }
        map.links.push(link)
        if (lair || c.theme === "forgotten-forest") link.path = []
        for (let i = start; i <= end; i++) {
            const trail = c.theme === "forgotten-forest" && !gate && Math.abs(i - mid) > 1
            const bend = trail ? Math.round(Math.sin(((i - start) * Math.PI * 2) / (end - start))) : 0
            // Keep two tiles of overlap through a turn. A one-tile throat requires
            // pixel-perfect alignment of a 64px Arcade body, even with an open door.
            const bridge = !gate && ((c.theme === "infernal-throne" && Math.abs(i-mid)<=2) ||
                (c.theme === 'abyssal-void' && Math.abs(i-mid)<=1+(a+b)%2))
            const narrow = (lair || c.theme === "necropolis") && !gate && Math.abs(i-mid)<=1
            const span = bridge || narrow || (trail && bend === 0) ? 2 : 3
            if (bridge) {
                for (const offset of [-2,-1,0,1]) {
                    const q = p(i,line+offset), index = q.y * width + q.x
                    if (offset === -2 || offset === 1) {
                        if (!map.cells[index]) {
                            map.channels.add(index)
                            if (horizontal) map.horizontalChannels.add(index)
                        }
                    }
                    else map.bridges.add(index)
                }
            }
            const shift = lair && !gate ? galleryOffset(i,mid,a) : Math.min(0, bend)
            if (lair || c.theme === "forgotten-forest") link.path.push(p(i, line + shift))
            const { x, y } = p(i, line - 1 + shift)
            map.carve(x, y, horizontal ? 1 : span, horizontal ? span : 1)
        }
        if (gate || a === entrance || b === entrance || passages.next() < 0.45) {
            const { x, y } = p(mid, line - 1),
                span = gate ? 3 : 2
            if (!gate) {
                const block = p(mid, line + 1)
                map.cells[block.y * width + block.x] = 0
            }
            link.door = {
                id: map.doors.length,
                x: x * tile,
                y: y * tile,
                width: (horizontal ? 1 : span) * tile,
                height: (horizontal ? span : 1) * tile,
                gate,
            }
            map.doors.push(link.door)
        }
    }
    const d = map.distances(),
        sealed = map.distances(true)
    const index = (r: Room) => r.y * width + r.x
    if (map.rooms.some((r) => d[index(r)] < 0 || sealed[index(r)] < 0 !== (r.id === boss))) return
    const gate = map.doors.find((v) => v.gate)!
    map.distance = Math.min(
        ...Array.from(
            { length: 3 },
            (_, i) => d[(gate.y / tile + (gate.height > tile ? i : 0)) * width + gate.x / tile + (gate.width > tile ? i : 0)],
        ),
    )
    const options = map.rooms.filter((r) => r.role === "sala" && !neighbors[entrance].includes(r.id))
    if (c.theme === 'abyssal-void') for (const index of map.channels) if (map.cells[index]) map.channels.delete(index)
    options[special.int(options.length)].role = "loja"
    return map
}

export function generate(c: Config, attempts = 24, saved?: { treasure?: Treasure }) {
    if (!valid(c)) throw Error("Configuração de masmorra inválida")
    if (!Number.isInteger(attempts) || attempts < 0 || attempts > 24) throw Error("Limite inválido")
    let seed = 1
    for (const char of `${c.theme}:${c.floor}:${c.size}:${c.seed}`) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619)
    const stream = new RNG(seed),
        { min, max } = presets[c.size]
    let best: DungeonLayout | undefined
    const finish = (map: DungeonLayout) => {
        if (!saved) return reserveTreasure(map, c)
        if (saved.treasure) {
            map.treasure = structuredClone(saved.treasure)
            map.rooms[map.treasure.room].role = "tesouro"
        }
        return map
    }
    const error = (d: DungeonLayout) => Math.max(0, min - d.distance, d.distance - max)
    for (let i = 0; i <= attempts; i++) {
        const map = candidate(c, stream.int(0x100000000), i === attempts)
        if (!map) continue
        if (!error(map)) return finish(map)
        if (!best || error(map) < error(best)) best = map
    }
    if (!best) throw Error("Planta desconectada")
    return finish(best)
}
