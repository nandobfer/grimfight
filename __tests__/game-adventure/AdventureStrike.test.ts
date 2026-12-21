import { expect, it } from "vitest"
import { crosses, hit, exits, clearance, type Strike } from "../../src/game/systems/Adventure/Expedition/AdventureStrike"
import { royalStrikes } from "../../src/game/systems/Adventure/Expedition/AdventureBalance"

const p = (x: number, y = 0) => ({ x, y })
// Every strike carries its own shape: the slot in a pattern never decides the geometry.
const shape = (kind: number) => royalStrikes[kind].shape
const strike: Strike = { kind: 0, shape: "circles", origin: p(0), points: [p(0)], angle: 0, radius: 10, length: 20, duration: 500, remaining: 300 }

it.each([0, 1, 2, 3])("forma %i: borda fechada, travessia e margem independente", kind => {
    const s = { ...strike, kind, shape: shape(kind) }
    const end = kind === 3 ? s.length : s.radius
    expect(hit(s, p(end))).toBe(true)
    expect(hit(s, p(end + 0.001))).toBe(false)
    expect(crosses(s, p(5, -20), p(5, 20))).toBe(true)
    expect(crosses(s, p(end + 1, -20), p(end + 1, 20))).toBe(false)
    const options = exits(s, p(5), 8)
    expect(options.length).toBeGreaterThan(1)
    for (const q of options) expect(clearance(s, q)).toBeGreaterThan(7.999)
})
it("respeita diagonais, limites angulares e o vértice", () => {
    const cone = { ...strike, kind: 1, shape: shape(1), angle: Math.PI / 2 }
    expect(hit(cone, p(5 * Math.sqrt(3), 5))).toBe(true)
    expect(hit(cone, p(8.67, 4.9))).toBe(false)
    expect(crosses(cone, p(-10, -1), p(10, -1))).toBe(false)
    const strip = { ...strike, kind: 3, shape: shape(3), angle: Math.PI / 4 }
    expect(hit(strip, p(15, 15))).toBe(false)
    expect(hit(strip, p(10, 10))).toBe(true)
    expect(hit(strip, p(-1, -1))).toBe(false)
})
it("sai da união inclusive com centros coincidentes", () => {
    const s = { ...strike, kind: 2, shape: shape(2), points: [p(-6), p(-6), p(6)] }
    expect(hit(s, p(6))).toBe(true)
    expect(hit(s, p(0, 8))).toBe(true)
    expect(hit(s, p(0, 8.01))).toBe(false)
    expect(exits(s, p(0), 1).some(q => Math.abs(q.x) < 0.01 && !hit(s, q))).toBe(true)
})
