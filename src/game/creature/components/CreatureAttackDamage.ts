/** Only the unamplified subtotal enters the final multiplier. */
export function effectiveAttackDamage(subtotal: number, amplificationPercent: number): number {
    return subtotal * (1 + amplificationPercent / 100)
}

type Contribution = { flat: number; percent: number }

export class CreatureAttackDamage {
    subtotal = 0
    private readonly sources = new Map<object, Contribution>()
    private amplification = 0

    get effective() {
        return this.amplify(this.subtotal)
    }

    amplify(value: number) {
        return effectiveAttackDamage(value, this.amplification)
    }

    reset(base: number) {
        this.subtotal = base
        this.sources.clear()
        this.amplification = 0
    }

    /** A copy owns both its fixed contribution and its share of the final multiplier. */
    set(source: object, contribution?: Contribution) {
        const previous = this.sources.get(source)
        if (contribution) this.sources.set(source, contribution)
        else this.sources.delete(source)
        this.subtotal += (contribution?.flat ?? 0) - (previous?.flat ?? 0)
        this.amplification = 0
        for (const entry of this.sources.values()) this.amplification += entry.percent
    }
}
