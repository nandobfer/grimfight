import { phases } from "./ArenaInteractives"

/** Reversible lid. Only the panel and outstanding visual deliveries own it. */
export class ChestAnimation {
    private progress = 0
    private hold = 0
    get index() {
        return Math.round(this.progress * (phases - 1))
    }
    land() {
        this.progress = 1
        this.hold = 160
    }
    cancel() {
        this.hold = 0
    }
    tick(ms: number, panel: boolean, pending: boolean) {
        this.hold = Math.max(0, this.hold - ms)
        const opening = panel || pending || this.hold > 0
        this.progress = Math.min(1, Math.max(0, this.progress + (opening ? ms : -ms) / 180))
    }
}
