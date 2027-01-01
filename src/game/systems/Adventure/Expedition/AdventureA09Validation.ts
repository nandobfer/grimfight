import { rites } from "../../../creature/classes/LastRites"
import type { Actions } from "./AdventureA09Snapshot"
import type { Point } from "../AdventureTypes"
const time = (n: number) => Number.isFinite(n) && n >= 0
function validCloud(c: { basic: boolean; pending: boolean; reserved: string[]; damage: number }) {
    return (
        typeof c.basic === "boolean" &&
        typeof c.pending === "boolean" &&
        (!c.pending || c.basic) &&
        time(c.damage) &&
        Array.isArray(c.reserved) &&
        c.reserved.every((k) => typeof k === "string" && k.startsWith("item:"))
    )
}
export function validActions(a: Actions, name: string, ids: Set<string>, inside: (p: Point) => boolean) {
    if (a.kind !== name) return false
    switch (a.kind) {
        case "cassio": {
            const s = a.state
            if (s?.phase === "priority") return typeof s.group === "string" && !!s.group && ids.has(s.victim)
            return !!s && (s.phase === "hidden" || s.phase === "exposed") && time(s.remaining) &&
                s.remaining <= rites[s.phase] && !!s.origin && inside(s.origin) &&
                typeof s.group === "string" && !!s.group &&
                (s.victim === undefined || ids.has(s.victim)) &&
                (s.phase === "hidden" ? s.impact === undefined : !!s.impact && inside(s.impact))
        }
        case "nala":
            return a.state.every(
                (f) => inside(f) && time(f.elapsed) && Number.isFinite(f.angle) && time(f.multiplier) && Number.isSafeInteger(f.index),
            )
        case "rokmora": {
            const s = a.state
            return (
                ["archer", "dragon", "chalice"].includes(s.phase) &&
                time(s.elapsed) &&
                time(s.pulse) &&
                s.waiting.every((f) => ids.has(f.target!) && time(f.remaining)) &&
                s.flying.every((f) => ids.has(f.target!) && time(f.remaining) && inside(f) && Number.isFinite(f.angle) && time(f.size))
            )
        }
        case "robilton": {
            const { channel, marks, flying, holes } = a.state
            return (
                (!channel ||
                    (time(channel.remaining) &&
                        time(channel.radius) &&
                        time(channel.multiplier) &&
                        time(channel.duration) &&
                        channel.duration > 0)) &&
                marks.every((m) => ids.has(m.target!) && Number.isSafeInteger(m.stacks) && m.stacks > 0 && m.stacks <= 10000) &&
                flying.every(
                    (f) =>
                        inside(f) &&
                        time(f.remaining) &&
                        Number.isFinite(f.angle) &&
                        time(f.radius) &&
                        time(f.multiplier) &&
                        (f.target ? ids.has(f.target) : f.radius > 0),
                ) &&
                holes.every((h) => inside(h) && time(h.remaining) && time(h.strength) && time(h.radius))
            )
        }
        case "maricuri":
            return (
                a.state.flasks.every(
                    (f) =>
                        inside(f.point) &&
                        inside({ x: f.startX, y: f.startY }) &&
                        validCloud(f) &&
                        time(f.elapsed) &&
                        time(f.burstElapsed) &&
                        ["flying", "priming", "bursting"].includes(f.phase),
                ) && a.state.clouds.every((c) => inside(c) && time(c.age) && time(c.remainder) && validCloud(c))
            )
        default:
            return false
    }
}
