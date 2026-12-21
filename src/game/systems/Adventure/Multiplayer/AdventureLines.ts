import type { Point } from "../AdventureTypes"
export type Line = { depth: number; color: number; alpha: number; width: number; points: Point[] }
const sources = new WeakMap<Phaser.Scene, Map<Phaser.GameObjects.Graphics, Line[]>>()
export function linesOf(scene: Phaser.Scene) {
    return [...(sources.get(scene)?.values() ?? [])].flat()
}
export function shareLines(scene: Phaser.Scene, g: Phaser.GameObjects.Graphics, lines: Line[]) {
    const group = sources.get(scene) ?? new Map<Phaser.GameObjects.Graphics, Line[]>()
    sources.set(scene, group)
    group.set(g, lines)
    g.once("destroy", () => group.delete(g))
}
export function validLine(l: Line) {
    return (
        !!l &&
        [l.depth, l.width, l.color, l.alpha].every(Number.isFinite) &&
        l.width > 0 &&
        l.width <= 10 &&
        Array.isArray(l.points) &&
        l.points.length <= 128 &&
        l.points.every((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y))
    )
}
