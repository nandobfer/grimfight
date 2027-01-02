import type { Creature } from "../../creature/Creature"
import { bodyExtentsOf, spawnPoint, type ArenaBounds } from "./ArenaBounds"

export function resolveSpawn(unit: Creature, point: { x: number; y: number }) {
    const result = findSpawnPoint(unit, point)
    if (!result) {
        console.warn("Sem posição livre para invocação", unit.name)
        unit.destroy(true)
    }
    return result
}

/** Existing combatants can retry placement without being discarded. */
export function findSpawnPoint(unit: Creature, point: { x: number; y: number }) {
    const { arenaBounds, walls } = unit.scene
    if (!arenaBounds || !Number.isFinite(arenaBounds.left)) return point
    const obstacles: ArenaBounds[] = []
    const objects = walls?.getChildren?.()
    for (const wall of Array.isArray(objects) ? objects : []) {
        const body = wall.body as Phaser.Physics.Arcade.StaticBody | null
        if (body && body.left < arenaBounds.right && body.right > arenaBounds.left && body.top < arenaBounds.bottom && body.bottom > arenaBounds.top)
            obstacles.push({ left: body.left, right: body.right, top: body.top, bottom: body.bottom })
    }
    return spawnPoint(point.x, point.y, bodyExtentsOf(unit), arenaBounds, obstacles)
}
