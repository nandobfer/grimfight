const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party } = require("./economyBrowser.cjs")

// Play through the entrance with ordinary movement, door and aim events only.
async function opening(page) {
    return page.evaluate(
        () =>
            new Promise((resolve) => {
                const start = s.combatClock.nowMs,
                    hp = h.health,
                    held = new Set()
                const agent = s.groups[0].agents[0]
                let contact
                function keys(codes) {
                    for (const code of held)
                        if (!codes.includes(code)) {
                            window.dispatchEvent(new KeyboardEvent("keyup", { code }))
                            held.delete(code)
                        }
                    for (const code of codes)
                        if (!held.has(code)) {
                            window.dispatchEvent(new KeyboardEvent("keydown", { code }))
                            held.add(code)
                        }
                }
                function finish() {
                    keys([])
                    clearTimeout(timer)
                    s.events.off("postupdate", step)
                    resolve({
                        time: s.combatClock.nowMs - start,
                        contact,
                        lost: hp - h.health,
                        alive: h.active,
                        kill: !agent.actor.active,
                        xp: ec.formation.total,
                        drops: ec.market.ground.map((d) => d.amount ?? d.item.key),
                    })
                }
                function step() {
                    const unit = agent.actor
                    if (!h.active || !unit.active) return finish()
                    const near = s.geometry.interaction.near
                    if (near && s.geometry.doors.includes(near) && near.available()) {
                        window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyE" }))
                        window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyE" }))
                    }
                    const v = s.view,
                        r = s.game.canvas.getBoundingClientRect()
                    const target = unit.visible ? unit : agent.spawn.origin
                    s.game.canvas.dispatchEvent(
                        new PointerEvent("pointermove", {
                            pointerType: "mouse",
                            bubbles: true,
                            clientX: r.left + ((target.x - v.x) * r.width) / v.width,
                            clientY: r.top + ((target.y - v.y) * r.height) / v.height,
                        }),
                    )
                    const dist = Math.hypot(target.x - h.x, target.y - h.y)
                    if (unit.visible && dist < 300) contact ??= s.combatClock.nowMs - start
                    if (unit.visible && dist < Math.min(260, h.calculateAttackRange() * 0.85)) return keys([])
                    const e = { left: 18, right: 18, top: 18, bottom: 18 }
                    const next = s.nav.route(h, target, e).path[0] ?? target
                    const dx = next.x - h.x,
                        dy = next.y - h.y
                    keys([Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "KeyD" : "KeyA") : dy > 0 ? "KeyS" : "KeyW"])
                }
                const timer = setTimeout(finish, 45000)
                s.events.on("postupdate", step)
            }),
    )
}
for (const n of [1, 2, 3, 4])
    test(`abertura com controles normais: ${n}`, async (t) => {
        process.env.DUNGEON_SIZE = "Pequena"
        process.env.DUNGEON_SEED = "12"
        const pages = await party(t, `opening-${n}`, n === 1 ? false : n)
        const results = await Promise.all(pages.map(opening))
        t.diagnostic(JSON.stringify(results))
        assert.ok(results[0].kill || !results[0].alive)
        if (results[0].kill) {
            await pages[0].waitForFunction(() => ec.formation.total > 0)
            const xp = await pages[0].evaluate(() => ec.formation.total)
            await Promise.all(pages.map((p) => p.waitForFunction((xp) => ec.formation.total === xp, xp)))
        }
    })
