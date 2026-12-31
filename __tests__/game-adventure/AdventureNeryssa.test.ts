import { setup } from "../support/neryssaArena"
import { expect, it } from "vitest"
import { AdventureLifeTide } from "../../src/game/systems/Adventure/Heroes/AdventureLifeTide"
import { DungeonLayout } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
import type { Creature } from "../../src/game/creature/Creature"

it("a Maré lançada acerta mesmo depois que Neryssa recua atrás da quina", () => {
    const { scene, unit, target, refill, tick } = setup()
    const map = new DungeonLayout(7, 7, 0)
    map.carve(0, 0, 7, 7)
    map.rooms.push({ x: 3, y: 3, id: 0, role: "sala", area: { x: 0, y: 0, width: 7, height: 7 } })
    scene.tideArea = new AdventureLifeTide(map, 100, () => true)
    Object.assign(unit, {
        control: {
            local: () => unit.x > 200,
            clearLine: (from: { x: number }) => from.x > 200,
            canCast: () => unit.canStartAbility(),
        },
    })
    refill()
    tick(100)
    expect([...unit.currents][0].target).toBe(target)
    unit.teleportTo(50, 410)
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
