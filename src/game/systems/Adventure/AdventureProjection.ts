import type { Point, Rect } from "./AdventureTypes"
import { inside } from "./AdventureGeometry"

// Full canvas, unrotated camera. Express its visible rectangle in world units.
export function cameraView(hero: Point, world: Point, screen: Point, halfLife: number, delta: number, previous?: Rect) {
    // Even at extreme aspect ratios, expose at most 5 × 3 regions including partial edges.
    const maxSpan = 4 * 512
    const zoom = Math.max(Math.min(screen.x / 960, screen.y / 540), screen.x / Math.min(world.x, maxSpan), screen.y / Math.min(world.y, maxSpan))
    const width = screen.x / zoom,
        height = screen.y / zoom
    const follow = (target: number, old: number, size: number, total: number) =>
        Math.max(0, Math.min(total - size, target + (old - target) * Math.pow(0.5, delta / halfLife) - size / 2))
    return {
        width,
        height,
        zoom,
        x: follow(hero.x, previous ? previous.x + previous.width / 2 : hero.x, width, world.x),
        y: follow(hero.y, previous ? previous.y + previous.height / 2 : hero.y, height, world.y),
    }
}

export function project(mouse: Point | undefined, css: Rect, view: Rect) {
    if (!mouse || !css.width || !css.height || !inside(mouse, css)) return
    return { x: view.x + ((mouse.x - css.x) * view.width) / css.width, y: view.y + ((mouse.y - css.y) * view.height) / css.height }
}

export function unit(x: number, y: number) {
    const length = Math.hypot(x, y)
    return length > 1e-6 ? { x: x / length, y: y / length } : { x: 0, y: 0 }
}

export function movement(keys: ReadonlySet<string>) {
    const axis = (key: string, arrow: string) => Number(keys.has("Key" + key) || keys.has("Arrow" + arrow))
    return unit(axis("D", "Right") - axis("A", "Left"), axis("S", "Down") - axis("W", "Up"))
}
