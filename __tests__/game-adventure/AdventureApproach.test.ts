import { describe, expect, it } from "vitest"
import { approachDistance, settled } from "../../src/game/systems/Adventure/AdventureApproach"
import { training } from "../../src/game/systems/Adventure/AdventureTypes"

const { approach, kite } = training

describe("approachDistance", () => {
    it.each([1, 64, 192, 1000])("fica dentro do alcance e aproxima mais o corpo a corpo (alcance %s)", (range) => {
        const melee = approachDistance(range, true, approach),
            ranged = approachDistance(range, false, approach)
        for (const stop of [melee, ranged]) {
            expect(stop).toBeGreaterThan(0)
            expect(stop).toBeLessThan(range)
        }
        expect(melee).toBeLessThan(ranged)
    })
    it("é proporcional ao alcance", () => {
        for (const melee of [true, false]) expect(approachDistance(300, melee, approach)).toBeCloseTo(approachDistance(100, melee, approach) * 3)
    })
    it.each([0, -10, NaN, Infinity])("alcance inválido (%s) dá parada finita e não negativa", (range) => {
        for (const melee of [true, false]) {
            const stop = approachDistance(range, melee, approach)
            expect(Number.isFinite(stop)).toBe(true)
            expect(stop).toBeGreaterThanOrEqual(0)
        }
    })
    it("limita frações fora de [0, 1] ao próprio alcance", () => {
        expect(approachDistance(100, true, { melee: 2, ranged: 2 })).toBe(100)
        expect(approachDistance(100, false, { melee: -1, ranged: -1 })).toBe(0)
    })
})

describe("settled", () => {
    const range = 100,
        stop = approachDistance(range, false, approach),
        between = (stop + range) / 2
    it("fora do alcance nunca assenta, mesmo já assentado", () => {
        expect(settled(range + 1, range, stop, true)).toBe(false)
        expect(settled(range + 1, range, stop, false)).toBe(false)
    })
    it("entre a parada e o alcance mantém o estado anterior (histerese)", () => {
        expect(settled(between, range, stop, false)).toBe(false)
        expect(settled(between, range, stop, true)).toBe(true)
    })
    it("dentro da parada assenta", () => {
        expect(settled(stop / 2, range, stop, false)).toBe(true)
    })
    it("as bordas exatas contam como dentro", () => {
        expect(settled(stop, range, stop, false)).toBe(true)
        expect(settled(range, range, stop, true)).toBe(true)
        expect(settled(range, range, stop, false)).toBe(false)
    })
})

it("a configuração mantém o corpo a corpo mais perto e o recuo à distância abaixo da parada", () => {
    expect(approach.melee).toBeGreaterThan(0)
    expect(approach.melee).toBeLessThan(approach.ranged)
    expect(approach.ranged).toBeLessThan(1)
    expect(approach.ranged).toBeGreaterThan(kite)
})
