import { Uriel } from "../../../creature/classes/Uriel"
import { validSolar, type SolarState } from "../../../creature/classes/UrielRules"
import type { Creature } from "../../../creature/Creature"
import { UrielEffects, type Dissolution } from "../../../fx/UrielEffects"

// The attack sprite already travels through AdventureCombatEvents.capture (perRoundFx).
type Snapshot = { index: number; state: SolarState; occupants: number; endings?: Dissolution[] }
class Replica {
    readonly fx: UrielEffects
    private lastEnding = 0
    private previous?: Dissolution[]
    constructor(readonly unit: Uriel) {
        this.fx = new UrielEffects(unit)
    }
    sync({ state, occupants, endings }: Snapshot) {
        if (Array.isArray(endings) && endings !== this.previous) {
            this.previous = endings
            // Several seals can finish in one step, in reverse creation order.
            for (const a of [...endings].sort((a, b) => a?.id - b?.id)) {
                if (
                    !a ||
                    !Number.isSafeInteger(a.id) ||
                    a.id <= this.lastEnding ||
                    a.id > state.sequence ||
                    ![a.x, a.y, a.radius, a.elapsed].every(Number.isFinite) ||
                    a.x < 0 ||
                    a.y < 0 ||
                    a.radius <= 0 ||
                    a.elapsed < 0 ||
                    state.seals.some((s) => s.id === a.id) ||
                    state.cast?.id === a.id
                )
                    continue
                this.fx.end(a, a.elapsed)
                this.lastEnding = a.id
            }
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
            if (u instanceof Uriel)
                rows.push({ index, state: structuredClone(u.solar), occupants: u.occupants, endings: u.captureDissolutions() })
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
