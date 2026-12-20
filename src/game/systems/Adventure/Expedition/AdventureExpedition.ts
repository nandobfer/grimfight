export type Phase = "explore" | "battle" | "won" | "loading" | "lost"
export class AdventureExpedition {
    private cleared = false
    resume(phase:Phase,revision:number){
        this.phase=phase
        this.cleared=phase==='won'
        this.revision=revision
    }
    bossesDefeated(floor: number) {
        return floor - 1 + Number(this.cleared)
    }
    phase: Phase = "explore"
    revision = 0
    vote?: { all: string[]; ready: string[]; until: number; composition: string }
    call(all: string[], now: number, composition: string) {
        if (this.vote || !all.length || !(this.phase === "explore" || this.phase === "won")) return
        this.vote = { all, ready: [], until: now + 30000, composition }
        this.revision++
    }
    cancel() {
        if (this.vote) {
            this.vote = undefined
            this.revision++
        }
    }
    check(now: number, composition: string) {
        if (this.vote && (now >= this.vote.until || composition !== this.vote.composition)) this.cancel()
    }
    confirm(id: string, revision: number) {
        const v = this.vote
        if (!v || revision !== this.revision || !v.all.includes(id) || v.ready.includes(id)) return false
        v.ready.push(id)
        if (v.ready.length !== v.all.length) return false
        this.cancel()
        return true
    }
    resolve(alive: boolean, kingAlive: boolean) {
        if (this.phase === "lost" || this.phase === "loading") return
        if (!alive) {
            this.phase = "lost"
            this.cancel()
            return "lost"
        }
        if (this.phase === "battle" && !kingAlive) {
            this.cleared = true
            this.phase = "won"
            this.revision++
            return "won"
        }
    }
}
