import { describe, expect, it } from "vitest"
import { damageMeterType, HealType, MeterType, RecountLedger, RecountUnit } from "../../src/game/tools/RecountLedger"
import type { DamageType } from "../../src/game/ui/DamageNumbers"

const unit = (id: string, level = 1): { id: string; name: string; level: number } => ({ id, name: id, level })

type Event =
    | { kind: "damage"; unit: RecountUnit; amount: number; type: DamageType; source: string }
    | { kind: "heal"; unit: RecountUnit; amount: number; type: HealType; source: string }

const alice = unit("alice")
const bob = unit("bob")

/** A known fight: mixed damage types, heals and shields across sources and units. */
const sequence: Event[] = [
    { kind: "damage", unit: alice, amount: 12.5, type: "normal", source: "Attack" },
    { kind: "damage", unit: alice, amount: 30, type: "fire", source: "Fireball" },
    { kind: "damage", unit: alice, amount: 7, type: "true", source: "Attack" },
    { kind: "damage", unit: bob, amount: 3, type: "poison", source: "Poison" },
    { kind: "damage", unit: bob, amount: 3, type: "poison", source: "Poison" },
    { kind: "damage", unit: bob, amount: 9, type: "normal", source: "wolf: Attack" },
    { kind: "heal", unit: alice, amount: 20, type: "healed", source: "Mend" },
    { kind: "heal", unit: alice, amount: 15, type: "shielded", source: "Barrier" },
    { kind: "heal", unit: bob, amount: 4, type: "healed", source: "Mend" },
    { kind: "heal", unit: alice, amount: 5, type: "healed", source: "Mend" },
]

function play(ledger: RecountLedger, events: Event[]) {
    for (const event of events) {
        if (event.kind === "damage") ledger.plotDamage(event.unit, event.amount, damageMeterType(event.type), event.source)
        else ledger.plotHealing(event.unit, event.amount, event.type, event.source)
    }
}

function expectedDamage(events: Event[], unitId: string, meter: MeterType, source?: string) {
    return events
        .filter((e) => e.kind === "damage" && e.unit.id === unitId && damageMeterType(e.type) === meter && (!source || e.source === source))
        .reduce((sum, e) => sum + e.amount, 0)
}

function expectedHealing(events: Event[], unitId: string, type: HealType, source?: string) {
    return events
        .filter((e) => e.kind === "heal" && e.unit.id === unitId && e.type === type && (!source || e.source === source))
        .reduce((sum, e) => sum + e.amount, 0)
}

describe("RecountLedger", () => {
    it("totals per unit and per source match the input events", () => {
        const ledger = new RecountLedger()
        play(ledger, sequence)
        const snapshot = ledger.snapshot()

        for (const meter of snapshot.damage) {
            const id = meter.character.id
            for (const type of ["physical", "magical", "true"] as const) {
                expect(meter[type]).toBeCloseTo(expectedDamage(sequence, id, type))
                for (const detail of meter.details) expect(detail[type]).toBeCloseTo(expectedDamage(sequence, id, type, detail.name))
            }
            const sources = new Set(sequence.filter((e) => e.kind === "damage" && e.unit.id === id).map((e) => e.source))
            expect(meter.details.map((d) => d.name).sort()).toEqual([...sources].sort())
        }

        for (const meter of snapshot.healing) {
            const id = meter.character.id
            for (const type of ["healed", "shielded"] as const) {
                expect(meter[type]).toBeCloseTo(expectedHealing(sequence, id, type))
                for (const detail of meter.details) expect(detail[type]).toBeCloseTo(expectedHealing(sequence, id, type, detail.name))
            }
        }

        const damageUnits = new Set(sequence.filter((e) => e.kind === "damage").map((e) => e.unit.id))
        const healingUnits = new Set(sequence.filter((e) => e.kind === "heal").map((e) => e.unit.id))
        expect(snapshot.damage.map((m) => m.character.id).sort()).toEqual([...damageUnits].sort())
        expect(snapshot.healing.map((m) => m.character.id).sort()).toEqual([...healingUnits].sort())
    })

    it("keeps every total equal to the sum of its parts", () => {
        const ledger = new RecountLedger()
        play(ledger, sequence)
        const snapshot = ledger.snapshot()

        for (const row of [...snapshot.damage, ...snapshot.damage.flatMap((m) => m.details)]) {
            expect(row.total).toBeCloseTo(row.physical + row.magical + row.true)
        }
        for (const row of [...snapshot.healing, ...snapshot.healing.flatMap((m) => m.details)]) {
            expect(row.total).toBeCloseTo(row.healed + row.shielded)
        }
    })

    it("reset zeroes everything and keeps one empty damage row per roster unit", () => {
        const ledger = new RecountLedger()
        play(ledger, sequence)
        ledger.reset([alice, bob])
        const snapshot = ledger.snapshot()

        expect(snapshot.healing).toEqual([])
        expect(snapshot.damage.map((m) => m.character.id)).toEqual([alice.id, bob.id])
        for (const meter of snapshot.damage) {
            expect(meter.total).toBe(0)
            expect(meter.details).toEqual([])
        }
    })

    it("bumps the revision on every change", () => {
        const ledger = new RecountLedger()
        const before = ledger.revision
        play(ledger, sequence)
        expect(ledger.revision).toBe(before + sequence.length)
        ledger.reset()
        expect(ledger.revision).toBe(before + sequence.length + 1)
    })

    it("snapshots are not affected by later changes", () => {
        const ledger = new RecountLedger()
        play(ledger, sequence)
        const snapshot = ledger.snapshot()
        const copy = JSON.parse(JSON.stringify(snapshot))

        play(ledger, sequence)
        ledger.reset([alice])
        expect(snapshot).toEqual(copy)
    })

    it("reuses the row object of units that did not change and reads the current level", () => {
        const ledger = new RecountLedger()
        const growing = unit("grow")
        play(ledger, sequence)
        ledger.plotDamage(growing, 1, "physical", "Attack")
        const first = ledger.snapshot()

        ledger.plotDamage(alice, 1, "physical", "Attack")
        const second = ledger.snapshot()
        const byId = (s: typeof first, id: string) => s.damage.find((m) => m.character.id === id)

        expect(byId(second, bob.id)).toBe(byId(first, bob.id))
        expect(byId(second, alice.id)).not.toBe(byId(first, alice.id))

        growing.level += 1
        expect(byId(ledger.snapshot(), growing.id)?.character.level).toBe(growing.level)
    })
})
