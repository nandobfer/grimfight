import { AdventureCompanion } from "../../src/game/systems/Adventure/Party/AdventureCompanion"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"
import { DungeonLayout, tile, world } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import { DungeonGeometry, openingMs } from "../../src/game/systems/Adventure/Dungeon/DungeonGeometry"
import { DungeonNavigation } from "../../src/game/systems/Adventure/Dungeon/DungeonNavigation"
import type { Creature } from "../../src/game/creature/Creature"

export function corridor() {
    const map = new DungeonLayout(14, 7, 0)
    map.carve(1, 3, 12, 1)
    map.doors.push({ x: 4 * tile, y: 3 * tile, width: tile, height: tile, id: 0, gate: false })
    const geo = new DungeonGeometry(map),
        nav = new DungeonNavigation(geo)
    const enemy = { ...world({ x: 5, y: 3 }), team: "enemy", active: true, visible: true, canBeTargeted: true, health: 10 }
    const leader = { ...world({ x: 6, y: 3 }), active: true, facing: "right", speed: 70 }
    const actor = {
        ...world({ x: 3, y: 3 }),
        width: 32,
        height: 32,
        scaleX: 1,
        scaleY: 1,
        originX: 0.5,
        originY: 0.75,
        health: 100,
        speed: 90,
        active: true,
        target: undefined,
        vx: 0,
        attacks: 0,
        attacking: false,
        rooted: false,
        moveLocked: false,
        facing: "right",
        baseAttackRange: 3,
        calculateAttackRange: () => tile * 3,
        getEnemyTeam: () => ({ getChildren: () => [enemy] }),
        scene: {
            enemyTeam: enemy.team,
            combatClock: { nowMs: 1 },
            combatProximity: { queryCircle: () => [enemy], queryAvoidanceNeighbors: () => [] },
        },
        animator: {
            walks: 0,
            walk() {
                this.walks++
            },
        },
        emit() {},
        idle() {},
        updateFacingDirection() {},
        startAttack() {
            this.attacks++
        },
        setVelocity(x: number) {
            this.vx = x
        },
        stopMoving() {
            this.vx = 0
        },
    }
    const ai = new AdventureCompanion(actor as unknown as Creature, new AdventureEncounter("test", "host"), nav, 0)
    ai.leader = leader as unknown as Creature
    const open = () => {
        geo.doors[0].activate()
        geo.tick(openingMs, () => {})
    }
    return { actor, enemy, ai, leader, open, geo, nav }
}
