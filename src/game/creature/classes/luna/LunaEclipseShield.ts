import { combatNow } from "../../../systems/CombatClock"
import { Lifetime } from "../../../tools/Lifetime"
import type { Luna } from "../Luna"
import { ECLIPSE_SHIELD_DURATION_MS } from "./LunaAspects"

type Layer = { amount: number; until: number }
type SavedLayer = { amount: number; remainingMs: number }

/** Only the temporary part of Luna's shield, earliest deadline first. */
export class LunaEclipseShield {
    private layers: Layer[] = []
    private life?: Lifetime

    constructor(private readonly owner: Luna) {}

    grant(amount: number) {
        if (amount > 0) this.add(amount, combatNow(this.owner.scene) + ECLIPSE_SHIELD_DURATION_MS)
    }

    private add(amount: number, until: number) {
        this.layers.push({ amount, until })
        if (this.life) return
        const events = this.owner.scene.events
        this.life = new Lifetime()
            .bindTo(this.owner, ["died", "destroy", "shield-broken"])
            .bindTo(events, ["gamestate", "shutdown"])
            .on(this.owner, "shield-absorbed", this.consume)
            .on(events, "preupdate", this.expire)
            .add(() => {
                this.layers.length = 0
                this.life = undefined
            })
    }

    consume = (amount: number) => {
        while (amount > 0 && this.layers.length) {
            const first = this.layers[0]
            const used = Math.min(first.amount, amount)
            first.amount -= used
            amount -= used
            if (!first.amount) this.layers.shift()
        }
        if (!this.layers.length) this.life?.dispose()
    }

    reconcile() {
        if (!this.layers.length) return
        if (this.owner.shield <= 0) return this.life?.dispose()
        let total = 0
        for (const layer of this.layers) total += layer.amount
        if (total > this.owner.shield) this.consume(total - this.owner.shield)
    }

    private expire = () => {
        this.reconcile()
        const now = combatNow(this.owner.scene)
        let due = 0
        for (const layer of this.layers) {
            if (layer.until > now) break
            due += layer.amount
        }
        // Luna debits the layers before loseShield can trigger shield-broken reactions.
        if (due > 0) this.owner.loseShield(Math.min(due, this.owner.shield))
    }

    snapshot(now: number) {
        this.reconcile()
        if (!this.layers.length) return undefined
        return this.layers.map(({ amount, until }) => ({ amount, remainingMs: Math.max(0, until - now) }))
    }

    restore(saved: SavedLayer[] = [], lunar = 0) {
        this.life?.dispose()
        if (!this.owner.active) return
        let available = Math.min(lunar, this.owner.shield)
        const now = combatNow(this.owner.scene)
        for (const layer of [...saved].sort((a, b) => a.remainingMs - b.remainingMs)) {
            const amount = Math.min(available, layer.amount)
            if (amount <= 0) break
            this.add(amount, now + layer.remainingMs)
            available -= amount
        }
    }
}
