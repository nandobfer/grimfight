const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party } = require("./economyBrowser.cjs")

// Dark Dungeon, seed 12: 8 → 4 → 8 → 9 → common chest in 5 → 6.
function walk(page, leader) {
    return page.evaluate(
        (leader) =>
            new Promise((resolve) => {
                const route = [
                    { x: 384, y: 1184 },
                    { x: 384, y: 1856 },
                    { x: 1248, y: 1856 },
                    { x: 1248, y: 1248 },
                    { x: 1248, y: 1152 },
                    { x: 1920, y: 1152 },
                ]
                const start = s.combatClock.nowMs,
                    held = new Set(),
                    contacts = new Set()
                const distance = (p) => Math.hypot(p.x - h.x, p.y - h.y)
                const groups = s.groups.map((g) => g.agents.map((a) => a.actor))
                let stage = 0,
                    last = h.health,
                    loss = 0,
                    press = 0,
                    idle = 0
                function keys(code) {
                    for (const key of held)
                        if (code !== key) {
                            window.dispatchEvent(new KeyboardEvent("keyup", { code: key }))
                            held.delete(key)
                        }
                    if (code && !held.has(code)) {
                        window.dispatchEvent(new KeyboardEvent("keydown", { code }))
                        held.add(code)
                    }
                }
                function finish() {
                    keys()
                    clearTimeout(timer)
                    s.events.off("postupdate", step)
                    resolve({
                        stage,
                        near: s.geometry.interaction.near?.label,
                        now: s.combatClock.nowMs - start,
                        x: h.x,
                        y: h.y,
                        loss,
                        alive: h.active,
                        contacts: [...contacts],
                        kills: groups.flat().filter((u) => !u.active).length,
                        gold: ec.wallet.gold,
                        items: ec.wallet.inventory.map((i) => i.key),
                        ground: ec.market.ground.map((d) => d.amount ?? d.item?.key),
                        opened: ec.market.opened,
                    })
                }
                function step() {
                    const now = s.combatClock.nowMs - start
                    loss += Math.max(0, last - h.health)
                    last = h.health
                    if (!h.active || stage === route.length) return finish()
                    const near = s.geometry.interaction.near
                    const door = near && s.geometry.doors.includes(near) && near.available()
                    const enemy = groups
                        .flat()
                        .filter((u) => u.active && u.visible && distance(u) < 450)
                        .sort((a, b) => distance(a) - distance(b))[0]
                    if (enemy) contacts.add(groups.findIndex((g) => g.includes(enemy)))
                    const drop = ec.market.ground.filter((d) => distance(d) < 510).sort((a, b) => distance(a) - distance(b))[0]
                    const chest = stage === 3 && !ec.market.opened.includes("chest:5")
                    if (near && now > press && (door || (leader && !enemy && (near.drop || near.key === "chest:5")))) {
                        for (const type of ["keydown", "keyup"]) window.dispatchEvent(new KeyboardEvent(type, { code: "KeyE" }))
                        press = now + 300
                    }
                    const target = enemy || drop || route[stage]
                    const v = s.view,
                        r = s.game.canvas.getBoundingClientRect()
                    s.game.canvas.dispatchEvent(
                        new PointerEvent("pointermove", {
                            pointerType: "mouse",
                            bubbles: true,
                            clientX: r.left + ((target.x - v.x) * r.width) / v.width,
                            clientY: r.top + ((target.y - v.y) * r.height) / v.height,
                        }),
                    )
                    if (!enemy && !drop && !chest && distance(target) < (stage === 3 ? 105 : 35)) {
                        keys()
                        idle ||= now
                        if (now - idle > 900) stage++
                        return
                    }
                    idle = 0
                    if (distance(target) < (enemy ? Math.min(260, h.calculateAttackRange() * 0.85) : 30)) return keys()
                    const dx = target.x - h.x,
                        dy = target.y - h.y
                    const horizontal =
                        enemy || drop ? Math.abs(dx) > Math.abs(dy) : [0, 1, 3, 4].includes(stage) ? Math.abs(dx) > 10 : Math.abs(dy) <= 10
                    keys(horizontal ? (dx > 0 ? "KeyD" : "KeyA") : dy > 0 ? "KeyS" : "KeyW")
                }
                const timer = setTimeout(finish, 95000)
                s.events.on("postupdate", step)
            }),
        leader,
    )
}

for (const n of [1, 2, 3, 4])
    test(`rota: ${n}`, async (t) => {
        process.env.DUNGEON_SIZE = "Pequena"
        process.env.DUNGEON_SEED = "12"
        const pages = await party(t, `route-${n}`, n === 1 ? false : n)
        const result = await Promise.all(pages.map((p, i) => walk(p, i === 0)))
        t.diagnostic(JSON.stringify(result))
        assert.ok(result[0].stage === 6 || !result[0].alive)
    })
