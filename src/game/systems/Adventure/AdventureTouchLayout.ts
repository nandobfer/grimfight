import type { Point, Rect } from "./AdventureTypes"

// Screen coordinates; the app container already excludes the safe area.
export function actionBox(
    w: number,
    h: number,
    origin: Point,
    radius: number,
    obstacles: Rect[],
    css: Pick<DOMRect, "width" | "height">,
    previous?: Rect,
    labelWidth = 96,
): Rect {
    const sx = w / (css.width || w),
        sy = h / (css.height || h)
    const width = Math.ceil(labelWidth * sx),
        height = Math.ceil(44 * sy)
    const right = w - width - 4,
        bottom = h - height - 4
    const clear = (r: Rect) =>
        obstacles.every((b) => r.x + width + 3 <= b.x || r.y + height + 3 <= b.y || b.x + b.width + 3 <= r.x || b.y + b.height + 3 <= r.y)
    if (
        previous &&
        previous.width === width &&
        previous.height === height &&
        previous.x <= right &&
        previous.y <= bottom &&
        clear(previous)
    )
        return previous
    const gap = radius + 10 * sy
    let best: Rect | undefined,
        score = Infinity
    const consider = (left: number, top: number) => {
        const x = Math.max(4, Math.min(right, left)),
            y = Math.max(4, Math.min(bottom, top))
        const dx = x + width / 2 - origin.x,
            dy = y + height / 2 - origin.y
        const distance = Math.hypot(Math.max(0, Math.abs(dx) - width / 2), Math.max(0, Math.abs(dy) - height / 2))
        const cost = Math.hypot(dx + width * 0.45, dy + gap + height / 2) + Math.max(0, gap - distance) * 6
        const r = { x, y, width, height }
        if (cost < score && clear(r)) {
            best = r
            score = cost
        }
    }
    const left = origin.x - width * 0.95,
        top = origin.y - gap - height
    for (const x of [left, origin.x - gap - width, origin.x + gap, right])
        for (const y of [top, origin.y - height / 2, origin.y + gap, bottom]) consider(x, y)
    if (!best || score > gap * 2) {
        // Search the edges of occupied regions on crowded phones.
        const xs = [4, right, left],
            ys = [4, bottom, top]
        for (const b of obstacles) {
            xs.push(b.x - width - 3, b.x + b.width + 3)
            ys.push(b.y - height - 3, b.y + b.height + 3)
        }
        for (const x of xs) for (const y of ys) consider(x, y)
    }
    // On exceptionally crowded screens reduce the label before covering a control.
    if (!best && width > Math.ceil(72 * sx)) return actionBox(w, h, origin, radius, obstacles, css, undefined, 72)
    return best ?? { x: right, y: bottom, width, height }
}
