/** Final percentages stack additively, after all ordinary stat modifiers. */
export function effectiveStat(subtotal: number, amplificationPercent: number): number {
    return subtotal * (1 + amplificationPercent / 100)
}

type Contribution = { flat: number; percent: number }

/** One instance per stat and holder. Reads never scan the equipped sources. */
export class FinalStatMultiplier {
    subtotal = 0
    private readonly sources = new Map<string, Contribution>()
    private amplification = 0

    get effective() {
        return this.excluding(0)
    }

    excluding(flat: number) {
        return effectiveStat(this.subtotal - flat, this.amplification)
    }

    reset(base: number) {
        this.subtotal = base
        this.sources.clear()
        this.amplification = 0
    }

    set(source: string, contribution?: Contribution) {
        const previous = this.sources.get(source)
        if (contribution) this.sources.set(source, contribution)
        else this.sources.delete(source)
        this.subtotal += (contribution?.flat ?? 0) - (previous?.flat ?? 0)
        this.amplification = 0
        for (const entry of this.sources.values()) this.amplification += entry.percent
    }
}
