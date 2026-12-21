// The pilot only sends movement, pointer and interact events to the game.
async function pilot(explore) {
    const { hit, exits } = await import("/src/game/systems/Adventure/Expedition/AdventureStrike.ts")
    const { bodyExtentsOf } = await import('/src/game/systems/Movement/ArenaBounds.ts')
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
            let path = link.a === a ? link.path : [...link.path].reverse()
            if (['forgotten-forest','infernal-throne','necropolis'].includes(s.settings.theme)) {
                // Follow the open side of bends, including the approach to each door.
                const from = map.rooms[a], to = map.rooms[id]
                // Navigate centres of 2x2 openings so small steering errors are safe.
                const queue = [[{x:from.x,y:from.y}]], visited = new Set()
                for (const steps of queue) {
                    const {x,y} = steps.at(-1)
                    if (x===to.x && y===to.y) { path = steps.map(p=>({x:p.x-.5,y:p.y-.5})); break }
                    for (const p of [{x:x+1,y},{x:x-1,y},{x,y:y+1},{x,y:y-1}]) {
                        const key = p.y * map.width + p.x
                        if (visited.has(key) || !map.free(p.x,p.y) || !map.free(p.x-1,p.y) || !map.free(p.x,p.y-1) || !map.free(p.x-1,p.y-1)) continue
                        visited.add(key)
                        queue.push([...steps,p])
                    }
                }
            }
            // The foot pivot is lower than the centre of the Arcade body.
            const body = bodyExtentsOf(h)
            const offset = ['forgotten-forest','infernal-throne','necropolis'].includes(s.settings.theme) ? (body.top-body.bottom)/2 : 0
            for (const p of path)
                points.push({ x: (p.x + 0.5) * 64, y: (p.y + 0.5) * 64 + offset })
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
            const via = route(id, start).reverse()
            for (const room of via.slice(1)) visit(room)
            const junction = via.findLast((room) => direct.includes(room))
            visit(junction)
            if (junction !== start) continue
            // Leave the side corridor before turning towards the southern doorway.
            points.push({ x: h.x, y: h.y })
        }
    }
    visit(end)
    const party = () =>
        [...s.formation.humans, ...s.formation.npc.values()].map(({ unit: u }) => ({
            id: u.id,
            name: u.name,
            hp: u.health,
            max: u.maxHealth,
            active: u.active,
            gear: [...u.items].map((i) => i.key),
        }))
    const progress = () => ({
        ...s.formation.experience.progress,
        hp: h.health,
        max: h.maxHealth,
        ms: s.combatClock.nowMs,
        party: party(),
    })
    const data = (window.journey = { rooms, kills, start: progress(), gear: ec.wallet.equipped, damage: 0 })
    data.combat = {}
    const guest = !s.economy.authority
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
        if (!guest && (phase === "explore" || phase === "battle"))
            for (const u of party()) {
                const metric = (data.combat[u.id] ??= { name: u.name, damage: 0, exploration: 0, falls: 0, revivals: 0 })
                if (metric.active && !u.active) metric.falls++
                if (metric.active === false && u.active) metric.revivals++
                if (metric.hp > u.hp) metric[phase === "battle" ? "damage" : "exploration"] += metric.hp - Math.max(0, u.hp)
                metric.active = u.active
                metric.hp = u.hp
            }
        for (const u of sources)
            if (!u.active && !kills.some((k) => k.id === u.id)) kills.push({ id: u.id, room: roomOf(u), name: u.name, ...progress() })
        if (h.level > 1) data.first ??= progress()
        let target, goal
        if (phase === "battle") {
            data.entry ??= { ...progress(), boss: e.king.maxHealth, equipped: ec.wallet.equipped }
            if (lastHP > h.health) data.damage += lastHP - h.health
            lastHP = h.health
            target = e.king
            const strike = guest ? e.view?.strike : e.boss.strike,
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
            // The second player guards the entrance until both accept the gate vote.
            if (!guest) {
                if (near?.bounds.gate) data.gate ??= progress()
                else if (near && s.geometry.doors.includes(near) && near.available()) {
                    key("KeyE", true)
                    key("KeyE", false)
                }
                // WASD follows orthogonal segments: skipping ahead would cut a bend.
                while (points[index] && dist(points[index]) < (['forgotten-forest','infernal-throne','necropolis'].includes(s.settings.theme)?20:16)) index++
                target = sources.filter((u) => u.active && u.visible && s.sight.sees(h, u)).sort((a, b) => dist(a) - dist(b))[0]
                if (!data.gate && (!target || dist(target) > h.calculateAttackRange() * 0.88)) goal = points[index]
                if (target && h.attackRange > 1 && dist(target) < 165 && target.attackRange <= 1 && s.settings.theme !== 'forgotten-forest') {
                    const back = points
                        .slice(0, index)
                        .reverse()
                        .find((p) => dist(p) > 32)
                    if (back) goal = back
                    if (s.settings.size === "small") goal = { x: h.x + (h.x - target.x), y: h.y + (h.y - target.y) }
                }
                const gate = e.gate.bounds
                const door = s.geometry.doors.find((d) => !d.bounds.gate && d.available() && s.geometry.interaction.eligible(h, d))
                if (!target && door) target = { x: door.bounds.x + door.bounds.width / 2, y: door.bounds.y + door.bounds.height / 2 }
                if (window.aimRecruit && s.formation.recruit.available()) target = s.formation.recruit
                else if (!target && near === s.formation.recruit) target = { x: gate.x + gate.width / 2, y: gate.y + gate.height / 2 }
                data.at = [
                    index,
                    Math.round(h.x),
                    Math.round(h.y),
                    target?.name,
                    h.health,
                    h.attackRange,
                    goal,
                    near?.label,
                    ec.panel?.type,
                ]
                if (goal && !target && !data.gate) {
                    if (!data.last || dist(data.last) > 10) data.last = { x: h.x, y: h.y, ms: s.combatClock.nowMs }
                    else if (s.combatClock.nowMs - data.last.ms > 1300) {
                        const t = (s.combatClock.nowMs - data.last.ms) % 1800
                        if (t < 500) goal = { x: 2 * h.x - goal.x, y: 2 * h.y - goal.y }
                    }
                }
            }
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
