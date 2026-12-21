import { expect, it } from "vitest"
import { accessiblePoint, adjacent } from "../../src/game/systems/Adventure/Heroes/AdventureRangedGeometry"
import { clearLine } from "../../src/game/systems/Adventure/AdventureGeometry"
import { wallContact, contactFraction } from "../../src/game/systems/Adventure/AdventureFlight"
import { tile } from "../../src/game/systems/Adventure/Dungeon/DungeonGenerator"
const origin = { x: 0, y: 0 },
    end = { x: 100, y: 0 },
    door = { x: 50, y: -10, width: 4, height: 50 }
it("restringe o frasco à face acessível e inclui vizinhos diagonais", () => {
    const p = accessiblePoint(origin, end, (a, b) => clearLine(a, b, [door]))
    expect(p.x).toBeLessThan(door.x)
    expect(p.x).toBeGreaterThan(door.x - 1)
    expect(adjacent(origin, { x: tile, y: tile })).toBe(true)
    expect(adjacent(origin, { x: tile * 2, y: 0 })).toBe(false)
})
it.each([12, 14, 18, 20])("zona %d: detecta getters do Arcade, respeita ordem e empate", (width) => {
    const body = { prev: origin, position: end, width, height: width, isCircle: true }
    class Victim {
        get x() {
            return 50
        }
        get y() {
            return -10
        }
        width = 4
        height = 50
    }
    const target = new Victim()
    expect(contactFraction(body, target)).toBe((target.x - width) / end.x)
    expect(wallContact(body, [door], target)).toBeDefined()
    expect(wallContact(body, [{ ...door, x: 60 }], target)).toBeUndefined()
})
