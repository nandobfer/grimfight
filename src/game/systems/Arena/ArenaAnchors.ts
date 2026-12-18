import type { ArenaGeometry } from "./ArenaGeometry"
export function perimeter(a: Pick<ArenaGeometry, "x" | "y" | "width" | "height">) {
    const left = a.x - a.width / 2,
        right = a.x + a.width / 2,
        top = a.y - a.height / 2,
        bottom = a.y + a.height / 2
    const y = bottom - 102.4
    return {
        left,
        right,
        top,
        bottom,
        shop: { x: right - 30.44, y },
        tavern: { x: left + 30.44, y },
    }
}

export function arenaAnchors(a: ArenaGeometry) {
    const edge = perimeter(a)
    const { left, right, top, bottom } = edge
    return {
        ...edge,
        torches: [left + 83, right - 83].flatMap((x) => [
            { x, y: top + 100 },
            { x, y: bottom - 90 },
        ]),
        throne: { x: a.x, y: a.bounds.top - 14 },
        timerBesideThrone: -a.width * 0.3,
        cornerWidth: Math.min(a.bounds.left - left, right - a.bounds.right),
        northHeight: a.bounds.top - top,
        southHeight: bottom - a.bounds.bottom,
        sides: [left + 42, right - 42],
    }
}
