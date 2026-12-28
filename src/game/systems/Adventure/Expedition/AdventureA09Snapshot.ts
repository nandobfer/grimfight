import type { Creature } from "../../../creature/Creature"
import { Rokmora } from "../../../creature/classes/Rokmora"
import { Robilton } from "../../../creature/classes/Robilton"
import { Maricuri } from "../../../creature/classes/Maricuri"
import { Nala } from "../../../creature/classes/Nala"

export function rangedActions(u: Creature, ids: Map<Creature, string>) {
    if (u instanceof Rokmora) return { kind: "rokmora", state: u.constellation(ids) } as const
    if (u instanceof Robilton) return { kind: "robilton", state: u.gravity(ids) } as const
    if (u instanceof Maricuri) return { kind: "maricuri", state: u.alchemy() } as const
    if (u instanceof Nala) return { kind: "nala", state: [...u.flying].map((s) => s.snapshot()) } as const
}
export type Actions = NonNullable<ReturnType<typeof rangedActions>>
export function restoreRanged(u: Creature, a: Actions, units: Map<string, Creature>) {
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
