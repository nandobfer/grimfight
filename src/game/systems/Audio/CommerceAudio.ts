import type { AudioDirector } from "./AudioDirector"
import type { Cue, Point } from "./AudioCatalog"
import { materialCue } from "./ItemSoundMaterial"

export const tradeMetrics = ["trade_gestures", "trade_accepted", "trade_confirmed", "trade_refused",
    "trade_cancelled", "trade_false_success", "trade_duplicates", "trade_blocked", "trade_dropped", "trade_muted"] as const
type Metric = typeof tradeMetrics[number]
type Outcome = "buy" | "buyBoard" | "buyBench" | "sell" | "deploy" | "reserve" | "refreshOffers" |
    "equip" | "remove" | "combine" | "refused" | "cancelled" | "move" | "drop"

type Resolution = { expected?: Cue; started: boolean; confirmed: boolean }
const confirmations = new Set<Cue>(["buy", "buyBoard", "buyBench", "sell", "deploy", "reserve", "refreshOffers", "equip", "remove", "combine"])

/** All synchronous handlers of the same release (including EventBus subscribers) share its identity. */
export function duringTrade(audio: CommerceAudio | undefined, gesture: object, run: () => void) {
    if (audio?.within) audio.within(gesture, run)
    else run()
}

export class CommerceAudio {
    private readonly resolved = new WeakMap<object, Resolution>()
    private readonly requested = new WeakSet<object>()
    private readonly early = new WeakMap<object, Cue[]>()
    private current?: object
    constructor(private director: AudioDirector, private count: (key: Metric) => void) {}

    within(gesture: object, run: () => void) {
        const previous = this.current
        this.current = gesture
        try { run() } finally { this.current = previous }
    }

    /** Capture identity before decoding, compare the actual start against the rule's receipt. */
    observer(cue: Cue, gesture = this.current) {
        if (!gesture) return
        const contact = cue.startsWith("land")
        if (!confirmations.has(cue) && !contact) return
        return (played: Cue) => this.started(gesture, played)
    }

    private started(gesture: object, cue: Cue) {
        const result = this.resolved.get(gesture)
        if (!result) {
            // A cached source may start synchronously before the rule returns.
            const pending = this.early.get(gesture) ?? []
            pending.push(cue)
            this.early.set(gesture, pending)
            return
        }
        // Equipment and character transfers have an additional material layer.
        if (cue.startsWith("land") && result.expected && !result.expected.startsWith("land")) return
        if (result.started) this.count("trade_duplicates")
        result.started = true
        if (cue !== result.expected) this.count("trade_false_success")
        else if (!result.confirmed) {
            result.confirmed = true
            this.count("trade_confirmed")
        }
    }

    duplicate() {
        this.count("trade_blocked")
    }

    touch(action: "lift" | "land", key: string, point?: Point) {
        const cue = materialCue(action, key)
        if (cue) this.director.play(cue, point)
    }

    private cue(outcome: Outcome, item?: string) {
        return outcome === "move" || outcome === "drop" ? materialCue("land", item ?? "") :
            outcome === "cancelled" ? undefined : outcome
    }

    /** Only a rule result can contribute to the transaction denominators. */
    record(outcome: Outcome, item?: string, gesture: object = this.current ?? {}) {
        if (this.resolved.has(gesture)) return
        const accepted = outcome !== "refused" && outcome !== "cancelled"
        this.resolved.set(gesture, { expected: accepted ? this.cue(outcome, item) : undefined, started: false, confirmed: false })
        for (const started of this.early.get(gesture) ?? []) this.started(gesture, started)
        this.early.delete(gesture)
        this.count("trade_gestures")
        this.count(accepted ? "trade_accepted" : outcome === "cancelled" ? "trade_cancelled" : "trade_refused")
    }

    /** Atomic rules supply their authoritative receipt directly. */
    report(outcome: Outcome, point?: Point, item?: string, gesture: object = this.current ?? {}, deferContact = false) {
        this.record(outcome, item, gesture)
        return this.settle(outcome, point, item, gesture, deferContact)
    }

    /** A request for sound cannot create or overwrite the rule result. */
    settle(outcome: Outcome, point?: Point, item?: string, gesture: object = this.current ?? {}, deferContact = false) {
        if (this.requested.has(gesture)) return this.duplicate()
        this.requested.add(gesture)
        if (outcome === "cancelled") return
        const cue = this.cue(outcome, item)
        const accepted = !!this.resolved.get(gesture)?.expected
        if (!cue) return this.count("trade_dropped")
        const play = () => this.director.play(cue, point, undefined, false, { gesture, trade: (status) => {
            if (accepted) this.count(status === "muted" ? "trade_muted" : "trade_dropped")
        } })
        if (!deferContact) return play()
        let pending = true
        return (arrived: boolean) => {
            if (!pending) return
            pending = false
            if (arrived) play()
            else this.count("trade_dropped")
        }
    }
}
