/**
 * Fixed crowd dispositions for the movement benchmark and the debug crowd scenario
 * (Phaser-free). Same kind + size + arena + seed always yields the same positions.
 *
 * - `dispersed`: each team spread over its half of the arena;
 * - `dense`: two tight clumps facing each other near the center;
 * - `corridor`: a wall band crosses the arena with a single central opening
 *   (`crowdObstacles`); both teams are lined up in a lane on each side of it and must
 *   pass through the opening to meet;
 * - `edges`: units hugging the arena borders (player on the left/bottom edges, enemy on
 *   the right/top edges).
 */

import { RNG } from "../../tools/RNG"
import type { ArenaBounds } from "./ArenaBounds"
import type { CrowdObstacle } from "./TrajectoryTracker"

export type CrowdLayoutKind = "dispersed" | "dense" | "corridor" | "edges"
export type CrowdTeam = "player" | "enemy"

export const CROWD_LAYOUTS: readonly CrowdLayoutKind[] = ["dispersed", "dense", "corridor", "edges"]
export const CROWD_SIZES: readonly number[] = [10, 25, 50]

export interface CrowdArena {
    left: number
    top: number
    width: number
    height: number
}

export function arenaBoundsOf(arena: CrowdArena): ArenaBounds {
    return { left: arena.left, top: arena.top, right: arena.left + arena.width, bottom: arena.top + arena.height }
}

/** Thickness of the corridor wall band (px). */
export const CORRIDOR_WALL_THICKNESS = 48
/** Width of the corridor opening (px), a few units wide. */
export const CORRIDOR_OPENING = 160

/** Wall blocks of a disposition (only the corridor has them). */
export function crowdObstacles(kind: CrowdLayoutKind, arena: CrowdArena): CrowdObstacle[] {
    if (kind !== "corridor") return []
    const cx = arena.left + arena.width / 2
    const top = arena.top + arena.height / 2 - CORRIDOR_WALL_THICKNESS / 2
    const openingLeft = cx - CORRIDOR_OPENING / 2
    const openingRight = cx + CORRIDOR_OPENING / 2
    return [
        { left: arena.left, top, width: openingLeft - arena.left, height: CORRIDOR_WALL_THICKNESS },
        { left: openingRight, top, width: arena.left + arena.width - openingRight, height: CORRIDOR_WALL_THICKNESS },
    ]
}

export interface CrowdSpawn {
    x: number
    y: number
    team: CrowdTeam
}

export function crowdSeed(kind: CrowdLayoutKind, units: number): number {
    let hash = 2166136261
    const text = `grimfight-crowd-${kind}-${units}`
    for (let index = 0; index < text.length; index++) {
        hash ^= text.charCodeAt(index)
        hash = Math.imul(hash, 16777619)
    }
    return hash >>> 0
}

/** Player units come first; the player gets the extra unit of an odd crowd. */
export function crowdTeamSizes(units: number): { player: number; enemy: number } {
    const total = Math.max(2, Math.floor(units))
    const player = Math.ceil(total / 2)
    return { player, enemy: total - player }
}

/** Keep a spawn inside the arena with a margin. */
function inside(arena: CrowdArena, x: number, y: number, margin: number): { x: number; y: number } {
    return {
        x: Math.min(arena.left + arena.width - margin, Math.max(arena.left + margin, x)),
        y: Math.min(arena.top + arena.height - margin, Math.max(arena.top + margin, y)),
    }
}

/** Unit margin from the walls (px). */
export const CROWD_EDGE_MARGIN = 20

export function crowdLayout(kind: CrowdLayoutKind, units: number, arena: CrowdArena, seed = crowdSeed(kind, units)): CrowdSpawn[] {
    const rng = new RNG(seed)
    const sizes = crowdTeamSizes(units)
    const spawns: CrowdSpawn[] = []
    const cx = arena.left + arena.width / 2
    const cy = arena.top + arena.height / 2
    const m = CROWD_EDGE_MARGIN

    const push = (team: CrowdTeam, x: number, y: number) => {
        const point = inside(arena, x, y, m)
        spawns.push({ x: point.x, y: point.y, team })
    }

    for (const team of ["player", "enemy"] as const) {
        const count = sizes[team]
        const playerSide = team === "player"

        for (let index = 0; index < count; index++) {
            switch (kind) {
                case "dispersed": {
                    const x = arena.left + m + rng.next() * (arena.width - 2 * m)
                    const halfTop = playerSide ? cy : arena.top
                    const y = halfTop + m + rng.next() * (arena.height / 2 - 2 * m)
                    push(team, x, y)
                    break
                }
                case "dense": {
                    // packed disc whose area grows with the unit count
                    const radius = 14 * Math.sqrt(count)
                    const angle = rng.next() * Math.PI * 2
                    const distance = Math.sqrt(rng.next()) * radius
                    const centerY = cy + (playerSide ? 1 : -1) * (radius + 24)
                    push(team, cx + Math.cos(angle) * distance, centerY + Math.sin(angle) * distance)
                    break
                }
                case "corridor": {
                    // two files per team in a lane about two units wide, beyond the wall band
                    const lane = index % 2 === 0 ? -14 : 14
                    const rank = Math.floor(index / 2)
                    const start = CORRIDOR_WALL_THICKNESS / 2 + 24
                    const step = Math.min(28, (arena.height / 2 - start - m) / Math.max(1, Math.ceil(count / 2)))
                    const y = playerSide ? cy + start + rank * step : cy - start - rank * step
                    push(team, cx + lane + (rng.next() - 0.5) * 4, y)
                    break
                }
                case "edges": {
                    // walk the two edges owned by the team
                    const t = (index + 0.5) / count
                    if (playerSide) {
                        // left edge from top to bottom, then bottom edge from left to right
                        if (t < 0.5) push(team, arena.left + m, arena.top + m + (t / 0.5) * (arena.height - 2 * m))
                        else push(team, arena.left + m + ((t - 0.5) / 0.5) * (arena.width - 2 * m), arena.top + arena.height - m)
                    } else {
                        // right edge from bottom to top, then top edge from right to left
                        if (t < 0.5) push(team, arena.left + arena.width - m, arena.top + arena.height - m - (t / 0.5) * (arena.height - 2 * m))
                        else push(team, arena.left + arena.width - m - ((t - 0.5) / 0.5) * (arena.width - 2 * m), arena.top + m)
                    }
                    break
                }
            }
        }
    }

    return spawns
}
