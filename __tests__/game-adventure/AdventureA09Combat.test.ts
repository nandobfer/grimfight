import { it, expect } from "vitest"
import { movementBlocked } from "../../src/game/systems/Adventure/Heroes/AdventureA09"
import { orderChainTargets } from "../../src/game/systems/ChainLightning/ChainLightningRules"
it("Yue mantém movimento durante Fire Ray salvo controle externo", () => {
    const u = { casting: true, frozen: false, moveLocked: false, name: "yue" }
    expect(movementBlocked(u)).toBe(false)
    expect(movementBlocked({ ...u, frozen: true })).toBe(true)
    expect(movementBlocked({ ...u, moveLocked: true })).toBe(true)
    expect(movementBlocked({ ...u, name: "robilton" })).toBe(true)
})
it("Statikk encontra o próximo salto visível e termina sem repetir", () => {
    const candidates = [1, 2, 3].map((x) => ({ target: x, x, y: 0 }))
    expect(orderChainTargets({ x: 0, y: 0 }, candidates, 4, (_, b) => b.x !== 1)).toEqual([2, 3])
    expect(orderChainTargets({ x: 0, y: 0 }, candidates, 4)).toEqual([1, 2, 3])
})
