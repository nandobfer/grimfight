import { Uriel } from "../../../creature/classes/Uriel"
import { validSolar, sealPeriod, sealTicks, type SolarState } from "../../../creature/classes/UrielRules"
import type { Creature } from "../../../creature/Creature"
import { UrielEffects } from "../../../fx/UrielEffects"

// The attack sprite already travels through AdventureCombatEvents.capture (perRoundFx).
type Snapshot = { index: number; state: SolarState; occupants: number }
class Replica {
    readonly fx: UrielEffects
    private previous?: SolarState
    constructor(readonly unit: Uriel) {
        this.fx = new UrielEffects(unit)
    }
    sync({ state, occupants }: Snapshot) {
        if (this.previous !== state) {
            for (const seal of this.previous?.seals ?? []) {
                if (seal.elapsed >= (sealTicks - 1) * sealPeriod && !state.seals.some((s) => s.id === seal.id)) this.fx.end(seal)
            }
            this.previous = state
        }
        this.fx.sync(state, occupants)
    }
    dispose() {
        this.fx.dispose()
    }
}
export class AdventureUrielEffects {
    private readonly replicas = new Map<Uriel, Replica>()
    private rows: Snapshot[] = []
    constructor(private readonly actors: Creature[]) {}
    capture() {
        const rows: Snapshot[] = []
        this.actors.forEach((u, index) => {
            if (u instanceof Uriel) rows.push({ index, state: structuredClone(u.solar), occupants: u.occupants })
        })
        return rows.length ? rows : undefined
    }
    apply(rows?: Snapshot[]) {
        this.rows = Array.isArray(rows)
            ? rows.filter(
                  (row) =>
                      row &&
                      Number.isSafeInteger(row.index) &&
                      this.actors[row.index] instanceof Uriel &&
                      Number.isSafeInteger(row.occupants) &&
                      row.occupants >= 0 &&
                      validSolar(row.state, (p) => p.x >= 0 && p.y >= 0),
              )
            : []
    }
    sync = () => {
        for (const [u, replica] of this.replicas)
            if (!this.rows.some((r) => this.actors[r.index] === u)) {
                replica.dispose()
                this.replicas.delete(u)
            }
        for (const row of this.rows) {
            const u = this.actors[row.index]
            if (!(u instanceof Uriel)) continue
            let replica = this.replicas.get(u)
            if (!replica) this.replicas.set(u, (replica = new Replica(u)))
            replica.sync(row)
        }
    }
    dispose() {
        for (const r of this.replicas.values()) r.dispose()
        this.replicas.clear()
        this.rows = []
    }
}
