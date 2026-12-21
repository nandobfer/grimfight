import { RNG } from "../../tools/RNG"
import { arenaAnchors } from "./ArenaAnchors"
import {chestLayout} from './ArenaInteractiveLayout'
import { ATMOSPHERE_FRAMES } from "./ArenaTheme"
import type { ArenaGeometry } from "./ArenaGeometry"
import { resolveTheme, type ArenaAppearance } from "./ArenaThemeRegistry"

export function compositionKey(a: ArenaGeometry, v: ArenaAppearance) {
    const g = a.grid
    return ["room", v.theme, v.seed, a.width, a.height, g.left, g.top, g.cellW, g.cellH, g.rows, g.cols].join(":")
}
export interface Piece {
    /** Wall atmosphere in dungeons goes over the masonry, below door leaves. */
    wall?: boolean
    horizontal?: boolean
    frame: string
    x: number
    y: number
    w: number
    h: number
}
export function compose(a: ArenaGeometry, v: ArenaAppearance, interactives = true) {
    const theme = resolveTheme(v),
        anchors = arenaAnchors(a),
        { left, right, top, throne } = anchors
    const material = new RNG(v.seed),
        cracks = new RNG(v.seed ^ 0x2a88),
        wear = new RNG(v.seed ^ 12345),
        wall = new RNG(v.seed ^ 33557),
        air = new RNG(v.seed ^ 77441)
    const pieces: Piece[] = [],
        effects: (Piece & { phase: number })[] = []
    const place = (frame: string, x: number, y: number, w: number, h: number) => pieces.push({ frame, x, y, w, h })
    const loop = (frame: string, x: number, y: number, w: number, h: number) => effects.push({ frame, x, y, w, h, phase: air.int(ATMOSPHERE_FRAMES) })
    const g = a.grid,
        b = a.bounds,
        above = new Map<number, number>()
    // Continue the same joints under the masonry. Clip only at the room perimeter.
    for (let j = Math.floor((b.top - g.top) / g.cellH); g.top + j * g.cellH < b.bottom; j++) {
        let previous = -1
        for (let i = Math.floor((b.left - g.left) / g.cellW); g.left + i * g.cellW < b.right; i++) {
            let id = material.int(theme.stones)
            while (id === previous || id === above.get(i)) id = (id + 1) % theme.stones
            previous = id
            above.set(i, id)
            const x = g.left + i * g.cellW,
                y = g.top + j * g.cellH
            place("stone" + id, x, y, g.cellW, g.cellH)
            if (cracks.next() < 0.22) place("crack" + ((i + j) & 3), x, y, g.cellW, g.cellH)
            if (wear.next() < 0.31) place("wear", x, y, g.cellW, g.cellH)
        }
    }
    const floorEnd = pieces.length
    const cw = anchors.cornerWidth
    for (const [side, y, ch] of [
        ["n", top, anchors.northHeight],
        ["s", b.bottom, anchors.southHeight],
    ] as const) {
        place(side + "w", left, y, cw, ch)
        place(side + "e", right - cw, y, cw, ch)
        const count = Math.max(1, Math.round((a.width - 2 * cw) / 96)),
            w = (a.width - 2 * cw) / count
        for (let i = 0; i < count; i++) place(side + (i === 0 ? 0 : i === count - 1 ? 3 : 1 + wall.int(2)), left + cw + w * i, y, w, ch)
    }
    for (const [side, x] of [
        ["w", left],
        ["e", right - cw],
    ] as const) {
        const count = Math.max(1, Math.round((b.bottom - b.top) / 100)),
            h = (b.bottom - b.top) / count
        for (let i = 0; i < count; i++) place(side + (i === 0 ? 0 : i === count - 1 ? 3 : 1 + wall.int(2)), x, b.top + h * i, cw, h)
    }
    const decorStart = pieces.length
    const facade = { x: throne.x - 89, y: throne.y - 77, w: 178, h: 77 }
    if (theme.crown) pieces.push({ frame: theme.crown, ...facade })
    for (const x of anchors.sides) {
        const sign = Math.sign(a.x - x),
            span = b.bottom - b.top
        if (theme.garland) {
            const attachment = 63 // distance from the throne axis to its outer spire
            const width = Math.min(87, a.width / 2 - attachment - 6)
            place(theme.garland, sign > 0 ? throne.x - attachment - width : throne.x + attachment, top + 24, width, 37 * (width / 87))
        }
        if (theme.river) {
            const count = Math.ceil(span / 96)
            for (let i = 0; i < count; i++) {
                const segment = [x + sign * 37 - 12, b.top + (i * span) / count, 24, span / count] as const
                if (theme.riverBed) place(theme.riverBed, ...segment)
                loop(theme.river, ...segment)
            }
        }
        const n = Math.floor(span / 170)
        if (theme.column) for (let i = 0; i < n; i++) place(theme.column, x - 30, b.top + (span * (i + 0.5)) / n - 50, 60, 100)
        for (let i = 0; i < 4; i++) loop("dust", x + sign * 32 - 22, b.top + ((span - 74) * (i + air.next())) / 4, 44, 74)
    }
    if (theme.crownLight) loop(theme.crownLight, facade.x, facade.y, facade.w, facade.h)
    if (!interactives) return { theme, anchors, pieces, effects, floorEnd, decorStart, interactives }
    for(const role of ['shop','tavern'] as const){
        const p=theme.interactives[role]
        place(p.base,anchors[role].x-p.pivot.x,anchors[role].y-p.pivot.y,p.size,p.size)
    }
    const chest=theme.interactives.chest
    const spot=chestLayout({x:left,y:top,width:a.width,height:a.height},chest)
    place(chest.base,spot.x,spot.y,chest.size,chest.size)
    return { theme, anchors, pieces, effects, floorEnd, decorStart, interactives }
}
