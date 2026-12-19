import type { Point } from "./AdventureTypes"

// Arcade writes the sprite only in postUpdate. At overlap time a slow frame
// may already have advanced through several physics steps since that sprite.
export function flightPosition(start: Point, previous: Point, current: Point): Point {
    return { x: start.x + (current.x - previous.x), y: start.y + (current.y - previous.y) }
}
