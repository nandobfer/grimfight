import type { Formation } from "../Adventure/Party/AdventureParty"
import type { AudioDirector } from "./AudioDirector"
import { sounds } from "./AudioCatalog"

type Receipt = { full?: boolean; revision: number; formation?: Formation }
export function raised(previous: Receipt | undefined, next: Receipt) {
    const before = previous?.formation, after = next.formation
    if (!previous || !before || !after || next.full || !Number.isSafeInteger(next.revision) ||
        next.revision <= previous.revision || after.total <= before.total) return 0
    let count = Math.max(0, after.level - before.level)
    for (const member of after.members) {
        const old = before.members.find(m => m.serial === member.serial)
        if (old) count += Math.max(0, member.level - old.level)
    }
    return count
}

/** One per scene/attempt. Wall time spaces transients independently of simulation speed. */
export class ProgressionAudio {
    private timers = new Set<ReturnType<typeof setTimeout>>()
    private lastLevel = -Infinity
    private lastReward = -Infinity
    private pendingLevel?: ReturnType<typeof setTimeout>
    private next = 0
    private round = -1
    private loot = false
    private gold = false

    constructor(private director: Pick<AudioDirector, "play" | "result" | "canSignal">) {}

    cancel() {
        for (const timer of this.timers) clearTimeout(timer)
        this.timers.clear()
        this.next = 0
        this.lastLevel = -Infinity
        this.lastReward = -Infinity
        this.pendingLevel = undefined
    }
    start(round: number) {
        if (round <= this.round) return
        this.round = round
        this.gold = this.loot = false
        this.cancel()
        this.director.play("roundStart")
    }
    credit() { this.gold = true }
    grantLoot() { this.loot = true }
    level(count = 1) {
        const now = performance.now()
        if (now - this.lastLevel < sounds.levelUp.groupMs) return count
        this.lastLevel = now
        // XP can reach the client just before the reliable boss victory.
        this.pendingLevel = this.detail("levelUp", 65)
        return count - 1
    }
    reward() {
        const now = performance.now()
        if (now - this.lastReward < sounds.reward.groupMs) return
        this.lastReward = now
        this.detail("reward")
    }
    victory(boss = false) {
        if (!this.director.result("victory", "roundVictory")) return
        this.next = Math.max(this.next, performance.now() + 175)
        if (this.pendingLevel !== undefined && this.timers.delete(this.pendingLevel)) {
            clearTimeout(this.pendingLevel)
            this.pendingLevel = this.detail("levelUp")
        }
        if (this.gold) this.detail("gold")
        this.detail("floorClear")
        if (boss || this.loot) this.reward()
    }
    loss(terminal: boolean) {
        if (this.director.result("defeat", terminal ? "gameOver" : "roundDefeat") && !terminal && this.gold)
            this.detail("gold", 180)
    }
    private detail(key: "reward" | "floorClear" | "levelUp" | "gold", delay = 0) {
        if (!this.director.canSignal()) return
        const now = performance.now()
        const due = Math.max(this.next, now + delay)
        if (due - now > 600) return
        this.next = due + 145
        if (due === now) {
            this.director.play(key)
            return
        }
        const timer = setTimeout(() => {
            this.timers.delete(timer)
            if (performance.now() - due < 100) this.director.play(key)
        }, due - now)
        this.timers.add(timer)
        return timer
    }
}
