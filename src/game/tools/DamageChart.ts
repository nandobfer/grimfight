import type { Creature } from "../creature/Creature"
import type { CreatureGroup } from "../creature/CreatureGroup"
import type { DamageType } from "../ui/DamageNumbers"
import { damageMeterType, type HealType, RecountLedger, type RecountSnapshot } from "./RecountLedger"
import { RecountPublisher } from "./RecountPublisher"

export type {
    DamageMeterSnapshot,
    DamageSourceSnapshot,
    HealingMeterSnapshot,
    HealingSourceSnapshot,
    MeterType,
    RecountSnapshot,
} from "./RecountLedger"

/**
 * The player's combat meter. Accounting is synchronous (every hit, heal and shield is summed
 * when it happens); the Recount overlay receives batched snapshots through `subscribe`.
 */
export class DamageChart {
    team: CreatureGroup
    readonly ledger = new RecountLedger()
    readonly publisher: RecountPublisher<RecountSnapshot>

    constructor(team: CreatureGroup) {
        this.team = team
        this.publisher = new RecountPublisher(this.ledger)
        this.reset()
    }

    plotHealing(character: Creature, amountHealed: number, healType: HealType, sourceName: string) {
        this.ledger.plotHealing(character, amountHealed, healType, sourceName)
        this.publisher.markDirty()
    }

    plotDamage(character: Creature, damageDealt: number, damageType: DamageType, sourceName: string) {
        this.ledger.plotDamage(character, damageDealt, damageMeterType(damageType), sourceName)
        this.publisher.markDirty()
    }

    subscribe = (listener: () => void) => this.publisher.subscribe(listener)

    getState = () => this.publisher.getState()

    /** Publishes the final totals immediately (end of the fight). */
    flush() {
        this.publisher.flushNow()
    }

    /** Zeroes the meter (one empty row per unit of the team) and publishes it immediately. */
    reset() {
        this.ledger.reset(this.team.getChildren())
        this.publisher.resetNow()
    }

    /** Cancels the pending batch and drops every consumer. */
    dispose() {
        this.publisher.dispose()
    }
}
