// The pilot only sends movement, pointer and interact events to the game.
async function pilot(explore) {
    const { hit, exits } = await import("/src/game/systems/Adventure/Expedition/AdventureStrike.ts")
    const map = s.layout,
        start = map.room("entrada").id,
        end = map.room("chefe").id
    function route(from, to) {
        const queue = [[from]],
            seen = new Set([from])
        for (const path of queue) {
            const at = path.at(-1)
            if (at === to) return path
            for (const { a, b } of map.links) {
                if (a !== at && b !== at) continue
                const n = a === at ? b : a
                if (!seen.has(n)) queue.push([...path, n])
                seen.add(n)
            }
        }
    }
    const kills = [],
        rooms = [start],
        points = []
    function visit(to) {
        for (const id of route(rooms.at(-1), to).slice(1)) {
            const a = rooms.at(-1),
                link = map.links.find((l) => (l.a === a && l.b === id) || (l.b === a && l.a === id))
            for (const p of link.a === a ? link.path : [...link.path].reverse())
                points.push({ x: (p.x + 0.5) * 64, y: (p.y + 0.5) * 64 })
            rooms.push(id)
        }
    }
    const sources = s.enemyTeam.getChildren().filter((u) => s.economy.sources.has(u))
    const roomOf = (u) => +s.economy.sources.get(u).id.split(":")[0]
    const direct = route(start, end)
    if (explore) {
        const branches = [...new Set(sources.map(roomOf))].filter((id) => !direct.includes(id))
        branches.sort((a, b) => route(start, a).length - route(start, b).length)
        for (const id of branches.slice(0, explore)) {
            visit(id)
            visit(start)
            // Leave the side corridor before turning towards the southern doorway.
            points.push({ x: h.x, y: h.y })
        }
    }
    visit(end)
    const progress = () => ({ ...s.formation.experience.progress, hp: h.health, max: h.maxHealth, ms: s.combatClock.nowMs })
    const data = (window.journey = { rooms, kills, start: progress(), gear: ec.wallet.equipped, damage: 0 })
    const dist = (p) => Math.hypot(p.x - h.x, p.y - h.y)
    const key = (code, on) => window.dispatchEvent(new KeyboardEvent(on ? "keydown" : "keyup", { code }))
    let lastHP,
        last = "",
        dest,
        previous,
        index = 0
    function step() {
        const e = s.expedition,
            phase = e.flow.phase,
            near = s.geometry.interaction.near
        for (const u of sources)
            if (!u.active && !kills.some((k) => k.id === u.id)) kills.push({ id: u.id, room: roomOf(u), name: u.name, ...progress() })
        if (h.level > 1) data.first ??= progress()
        let target, goal
        if (phase === "battle") {
            data.entry ??= { ...progress(), boss: e.king.maxHealth, equipped: ec.wallet.equipped }
            if (lastHP > h.health) data.damage += lastHP - h.health
            lastHP = h.health
            target = e.king
            const strike = e.boss.strike,
                c = e.center
            data.at = [target.health, h.health, h.target?.name, h.x, h.y]
            if (!strike || previous !== strike.kind) dest = undefined
            previous = strike?.kind
            if (strike && hit(strike, h))
                dest ??= exits(strike, h, 12)
                    .filter((q) => Math.max(Math.abs(q.x - c.x), Math.abs(q.y - c.y)) < 216)
                    .sort((a, b) => dist(a) - dist(b))[0]
            goal = strike ? dest : dist(target) > h.calculateAttackRange() * 0.8 ? target : null
        } else if (phase === "explore") {
            if (near?.bounds.gate) data.gate ??= progress()
            else if (near && s.geometry.doors.includes(near) && near.available()) {
                key("KeyE", true)
                key("KeyE", false)
            }
            while (points[index] && dist(points[index]) < 16) index++
            target = sources.filter((u) => u.active && u.visible && s.sight.sees(h, u)).sort((a, b) => dist(a) - dist(b))[0]
            if (!data.gate && (!target || dist(target) > h.calculateAttackRange() * 0.88)) goal = points[index]
            if (target && h.attackRange > 1 && dist(target) < 125 && target.attackRange <= 1) {
                const back = points
                    .slice(0, index)
                    .reverse()
                    .find((p) => dist(p) > 32)
                if (back) goal = back
            }
            const gate = e.gate.bounds
            if (!target && near === s.formation.recruit) target = { x: gate.x + gate.width / 2, y: gate.y + gate.height / 2 }
            data.at = [index, Math.round(h.x), Math.round(h.y), target?.name, h.health, h.attackRange, goal]
        } else if (!data.result) {
            if (lastHP && phase === "lost") data.damage += lastHP
            data.result = { phase, ...progress() }
        }
        let next = ""
        if (goal && dist(goal) > 7) {
            if (Math.abs(goal.x - h.x) > 5) next += goal.x < h.x ? "A" : "D"
            if (Math.abs(goal.y - h.y) > 5) next += goal.y < h.y ? "W" : "S"
        }
        for (const k of last) if (!next.includes(k)) key("Key" + k, false)
        for (const k of next) key("Key" + k, true)
        last = next
        if (target && s.view) {
            const v = s.view,
                canvas = s.game.canvas,
                r = canvas.getBoundingClientRect()
            canvas.dispatchEvent(
                new PointerEvent("pointermove", {
                    pointerType: "mouse",
                    clientX: r.left + ((target.x - v.x) * r.width) / v.width,
                    clientY: r.top + ((target.y - v.y) * r.height) / v.height,
                }),
            )
        }
    }
    s.events.on("postupdate", step)
    s.events.once("shutdown", () => s.events.off("postupdate", step))
}
module.exports = { pilot }
