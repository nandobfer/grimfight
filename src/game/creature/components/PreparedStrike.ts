import { Lifetime } from "../../tools/Lifetime"
import type { Creature } from "../Creature"

/** A prepared strike belongs to the caster only until it is released. */
export function prepareStrike(owner: Creature, delay: number, fire: () => void, discard?: () => void) {
    if (owner.frozen) return discard?.()
    const life = new Lifetime().bindTo(owner, ["frozen", "destroy"]).bindTo(owner.scene.events, ["gamestate", "shutdown"])
    if (discard) life.add(discard)
    life.delayedCall({ delayedCall: (ms, callback) => owner.scene.scheduleRoundCall(ms, callback) }, delay, () => {
        if (life.disposed) return
        if (discard) life.release(discard)
        life.dispose()
        fire()
    })
}
