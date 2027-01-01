import { Cassio } from "../../../creature/classes/Cassio"
import type { Creature } from "../../../creature/Creature"
import { Rokmora } from "../../../creature/classes/Rokmora"
import { Robilton } from "../../../creature/classes/Robilton"
import { Maricuri } from "../../../creature/classes/Maricuri"
import { Nala } from "../../../creature/classes/Nala"

export function rangedActions(u: Creature, ids: Map<Creature, string>) {
    if (u instanceof Cassio && u.ritual) {
        const { phase, origin, victim, group, impact } = u.ritual
        return { kind: "cassio", state: { phase, origin, impact, group, victim: victim && ids.get(victim), remaining: u.remainingRite } } as const
    }
    if (u instanceof Cassio) {
        const state = u.savedPriority(ids)
        if (state) return {kind:"cassio",state} as const
    }
    if (u instanceof Rokmora) return { kind: "rokmora", state: u.constellation(ids) } as const
    if (u instanceof Robilton) return { kind: "robilton", state: u.gravity(ids) } as const
    if (u instanceof Maricuri) return { kind: "maricuri", state: u.alchemy() } as const
    if (u instanceof Nala) return { kind: "nala", state: [...u.flying].map((s) => s.snapshot()) } as const
}
export type Actions = NonNullable<ReturnType<typeof rangedActions>>
export function restoreRanged(u: Creature, a: Actions, units: Map<string, Creature>) {
    if (a.kind === "cassio" && u instanceof Cassio && u.active) {
        if (a.state.phase === "priority") return u.restorePriority(units.get(a.state.victim), a.state.group)
        if (u.frozen) return
        const {victim, remaining, ...state} = a.state
        const target = victim ? units.get(victim) : undefined
        u.beginRite({...state, victim: target && target.team !== u.team ? target : undefined}, remaining)
    }
    if (a.kind === "rokmora" && u instanceof Rokmora) u.resumeStars(a.state, units)
    if (a.kind === "robilton" && u instanceof Robilton) u.resumeGravity(a.state, units)
    if (a.kind === "maricuri" && u instanceof Maricuri) u.resumeAlchemy(a.state)
    if (a.kind === "nala" && u instanceof Nala) {
        const salvos=new Map<number,object>()
        for(const s of a.state){
            if(!salvos.has(s.elapsed)) salvos.set(s.elapsed,{})
            u.launchSerpent(s,salvos.get(s.elapsed))
        }
    }
}
