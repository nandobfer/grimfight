import type { AudioDirector } from "./AudioDirector"
import type { Point } from "./AudioCatalog"
import { materialCue } from "./ItemSoundMaterial"

export const tradeMetrics = ["trade_gestures", "trade_accepted", "trade_confirmed", "trade_refused",
    "trade_cancelled", "trade_false_success", "trade_duplicates", "trade_blocked", "trade_dropped", "trade_muted"] as const
type Metric = typeof tradeMetrics[number]
type Outcome = "buy" | "buyBoard" | "buyBench" | "sell" | "deploy" | "reserve" | "refreshOffers" |
    "equip" | "remove" | "combine" | "refused" | "cancelled" | "move" | "drop"

export class CommerceAudio {
    private readonly resolved = new WeakSet<object>()
    constructor(private director: AudioDirector, private count: (key: Metric) => void) {}

    duplicate() {
        this.count("trade_blocked")
    }

    touch(action: "lift" | "land", key: string, point?: Point) {
        const cue = materialCue(action, key)
        if (cue) this.director.play(cue, point)
    }

    settle(outcome: Outcome, point?: Point, item?: string, gesture: object = {}) {
        if (this.resolved.has(gesture)) return this.duplicate()
        this.resolved.add(gesture)
        this.count("trade_gestures")
        if (outcome === "cancelled") return this.count("trade_cancelled")
        const accepted = outcome !== "refused"
        this.count(accepted ? "trade_accepted" : "trade_refused")
        const cue = outcome === "move" || outcome === "drop" ? materialCue("land", item ?? "") : outcome
        if (!cue) return this.count("trade_dropped")
        let started = false
        this.director.play(cue, point, undefined, false, { trade: (status, key) => {
            if (status === "started") {
                if (started) this.count("trade_duplicates")
                else if (key !== cue) this.count("trade_false_success")
                else if (accepted) this.count("trade_confirmed")
                started = true
            } else if (accepted) this.count(status === "muted" ? "trade_muted" : "trade_dropped")
        } })
    }
}
