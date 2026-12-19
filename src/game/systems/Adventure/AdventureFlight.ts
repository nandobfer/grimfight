import type { Point, Rect } from "./AdventureTypes"
import { entryFraction } from "./AdventureGeometry"

export type FlightBody = { prev: Point; position: Point; width: number; height: number }

// Sweep the top-left of the actual Arcade body against expanded bounds. Earlier
// substeps have already passed worldstep. A tie still belongs to the wall.
export function clearFlight({ prev, position, width, height }: FlightBody, walls: readonly Rect[], victim?: Rect) {
    const contact = victim ? Math.min(1, entryFraction(prev, position, victim, width, height)) : 1
    return !walls.some(wall => entryFraction(prev, position, wall, width, height) <= contact)
}

// Arcade writes the sprite only in postUpdate. At overlap time a slow frame
// may already have advanced through several physics steps since that sprite.
export function flightPosition(start: Point, previous: Point, current: Point): Point {
    return { x: start.x + (current.x - previous.x), y: start.y + (current.y - previous.y) }
}
