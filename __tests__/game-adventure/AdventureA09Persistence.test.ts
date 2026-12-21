import { expect, it } from "vitest"
import { validActions } from "../../src/game/systems/Adventure/Expedition/AdventureA09Validation"
import type { Actions } from "../../src/game/systems/Adventure/Expedition/AdventureA09Snapshot"
const ids = new Set(["npc:2", "king"])
const inside = ({ x, y }: { x: number; y: number }) => x >= 0 && y >= 0
const phases: Actions[] = [
    { kind: "rokmora", state: { phase: "chalice", pulse: 30, elapsed: 200, waiting: [{ target: "king", remaining: 13 }], flying: [] } },
    {
        kind: "maricuri",
        state: { flasks: [], clouds: [{ age: 10, remainder: 2, basic: true, pending: false, x: 1, y: 2, damage: 5, reserved: [] }] },
    },
    { kind: "nala", state: [{ elapsed: 5, angle: 1, x: 1, y: 2, index: 0, multiplier: 1 }] },
    {
        kind: "robilton",
        state: {
            marks: [{ target: "king", stacks: 2 }],
            channel: { remaining: 50, duration: 100, multiplier: 1, radius: 20 },
            holes: [],
            flying: [],
        },
    },
]
it.each(phases)("$kind: aceita fase serializada e rejeita troca de dono ou referências inválidas", (a) => {
    expect(validActions(JSON.parse(JSON.stringify(a)), a.kind, ids, inside)).toBe(true)
    expect(validActions(a, "vania", ids, inside)).toBe(false)
    expect(validActions(a, a.kind, new Set(), () => false)).toBe(false)
})
