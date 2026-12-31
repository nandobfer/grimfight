import { setup } from "../support/neryssaArena"
import { expect, it } from "vitest"
import { AdventureLifeTide } from "../../src/game/systems/Adventure/Heroes/AdventureLifeTide"
import { DungeonLayout, tile } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import { DungeonGeometry } from "../../src/game/systems/Adventure/Dungeon/DungeonGeometry"
import { DungeonNavigation } from "../../src/game/systems/Adventure/Dungeon/DungeonNavigation"
import { AdventureEnemy } from "../../src/game/systems/Adventure/AdventureEnemy"
import { AdventureEnemySimulation } from "../../src/game/systems/Adventure/AdventureEnemySimulation"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"
import { AdventureController } from "../../src/game/systems/Adventure/AdventureController"
import type { Creature } from "../../src/game/creature/Creature"

it("a Maré lançada acerta mesmo depois que Neryssa recua atrás da quina", () => {
    const { scene, unit, target, refill, tick } = setup()
    const map = new DungeonLayout(10, 9, 0)
    map.carve(4, 1, 2, 7)
    map.carve(1, 5, 5, 3)
    map.rooms.push({ x: 4, y: 5, id: 0, role: "sala", area: { x: 1, y: 1, width: 5, height: 7 } })
    const nav = new DungeonNavigation(new DungeonGeometry(map))
    const group = new AdventureEnemySimulation()
    const encounter = new AdventureEncounter("room", "caster")
    const origin = { x: target.x, y: target.y }
    const enemy = new AdventureEnemy(
        target,
        encounter,
        unit,
        nav,
        { id: "guard", name: target.name, origin, patrol: [origin], seed: 1 },
        group,
    )
    target.control = enemy
    const controller = new AdventureController(unit, encounter, nav.geo)
    unit.control = controller
    scene.tideArea = new AdventureLifeTide(map, tile, (u, tracked) => u === target && enemy.eligibleForTide(tracked))
    const perceive = (now: number) => {
        group.update(unit)
        enemy.behavior.step(now, controller.local(target) ? unit : undefined, false, true, true)
    }
    perceive(0)
    expect(enemy.behavior.state).toBe("pursuit")
    refill()
    tick(100)
    expect([...unit.currents][0].target).toBe(target)
    unit.teleportTo(160, 410)
    perceive(100)
    expect(enemy.behavior.state).toBe("search")
    expect(enemy.eligibleForTide(false)).toBe(false)
    expect(controller.clearLine([...unit.currents][0].state, target)).toBe(true)
    expect(unit.canStartAbility()).toBe(false)
    tick()
    expect(target.health).toBeLessThan(target.maxHealth)
})

it("fixa sala, corredor ou câmara do chefe e respeita percepção e cobertura", () => {
    const map = new DungeonLayout(9, 3, 0)
    map.carve(0, 0, 9, 3)
    map.rooms.push(
        { x: 1, y: 1, id: 0, role: "sala", area: { x: 0, y: 0, width: 3, height: 3 } },
        { x: 7, y: 1, id: 1, role: "chefe", area: { x: 6, y: 0, width: 3, height: 3 } },
    )
    let combat = true,
        visible = true,
        open = true
    const local = new AdventureLifeTide(map, 10, () => combat)
    const unit = (x: number) =>
        ({ x, y: 10, active: true, control: { local: () => visible, clearLine: () => open } }) as unknown as Creature
    const owner = unit(12),
        boss = unit(72),
        hall = unit(40)
    const zone = local.region(owner)
    expect(local.eligible(owner, boss, zone, true)).toBe(false)
    expect(local.eligible(owner, unit(59), local.region(hall), true)).toBe(true)
    expect(local.eligible(owner, boss, local.region(hall), true)).toBe(false)
    expect(local.eligible(owner, boss, local.region(boss), true)).toBe(true)
    owner.x = 70
    expect(local.eligible(owner, boss, zone, true)).toBe(false)
    combat = false
    expect(local.eligible(owner, boss, local.region(boss), true)).toBe(false)
    visible = false
    expect(local.eligible(owner, boss, local.region(boss), false)).toBe(false)
    visible = true
    open = false
    expect(local.eligible(owner, boss, local.region(boss), false, owner)).toBe(false)
})
