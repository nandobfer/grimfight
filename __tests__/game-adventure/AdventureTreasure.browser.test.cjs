const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, wait, shot } = require("./economyBrowser.cjs")
const { walk, aim } = require("./economyRoute.cjs")
process.env.DUNGEON_SIZE = "Pequena"
test("desvio opcional com combate normal por WASD e mira", async (t) => {
    process.env.DUNGEON_SEED = "12"
    const hero = process.env.HERO || "Megamin",
        name = `rota-${hero}`
    const [p] = await party(t, name, false, hero)
    await p.mouse.move(1050, 384)
    await shot(p, name + "-entrada")
    await walk(p, "y", 1856)
    await walk(p, "x", 1952)
    await walk(p, "y", 2000)
    await walk(p, "x", 2150)
    assert.equal(await p.evaluate(() => s.geometry.doors[4].open), false)
    await shot(p, name + "-porta")
    await walk(p, "x", 2350)
    await wait(p, () => s.geometry.doors[4].open)
    await walk(p, "x", 2180)
    await shot(p, name + "-recuo")
    await p.evaluate(() => {
        const units = s.groups.at(-1).agents.map((a) => a.actor)
        const keys = new Set()
        const move = (want) => {
            for (const code of keys)
                if (!want.includes(code)) {
                    window.dispatchEvent(new KeyboardEvent("keyup", { code }))
                    keys.delete(code)
                }
            for (const code of want)
                if (!keys.has(code)) {
                    window.dispatchEvent(new KeyboardEvent("keydown", { code }))
                    keys.add(code)
                }
        }
        const distance = (u) => Math.hypot(u.x - h.x, u.y - h.y)
        let side = 1
        const step = () => {
            const target =
                h.name === "maximus" && units[0].active
                    ? units[0]
                    : units.filter((u) => u.active).sort((a, b) => distance(a) - distance(b))[0]
            if (!target || !h.active) {
                move([])
                s.events.off("postupdate", step)
                window.done = true
                return
            }
            const r = s.game.canvas.getBoundingClientRect(),
                v = s.view
            s.game.canvas.dispatchEvent(
                new PointerEvent("pointermove", {
                    pointerType: "mouse",
                    bubbles: true,
                    clientX: r.left + ((target.x - v.x) * r.width) / v.width,
                    clientY: r.top + ((target.y - v.y) * r.height) / v.height,
                }),
            )
            if (h.x < 2390) return move(["KeyD"])
            const want = []
            if (h.name !== "maximus") {
                if (h.y > 2000) side = -1
                if (h.y < 1956) side = 1
                want.push(side > 0 ? "KeyS" : "KeyW")
                if (distance(target) < 170 && h.x > 2410) want.push("KeyA")
                if (distance(target) > h.calculateAttackRange() * 0.95) want.push("KeyD")
            } else {
                const dx = target.x - h.x,
                    dy = target.y - h.y
                const angle = Math.atan2(dy, dx) + (distance(target) < 68 ? 1.38 : 0)
                if (Math.abs(Math.cos(angle)) > 0.4) want.push(Math.cos(angle) > 0 ? "KeyD" : "KeyA")
                if (Math.abs(Math.sin(angle)) > 0.4) want.push(Math.sin(angle) > 0 ? "KeyS" : "KeyW")
            }
            move(want)
        }
        s.events.on("postupdate", step)
    })
    await wait(p, () => window.done || !h.active)
    const verdict = await p.evaluate(() => ({
        health: h.health,
        alive: h.active,
        guards: s.groups.at(-1).agents.map((a) => a.actor.health),
        drops: ec.market.ground,
    }))
    t.diagnostic(JSON.stringify(verdict))
    if (!verdict.alive && process.env.HERO) {
        await shot(p, name + "-derrota")
        assert.equal(await p.evaluate(() => s.encounter.phase), "defeat")
        assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem("grimfight:adventure:expedition"))?.ended), true)
        return
    }
    assert.ok(verdict.alive)
    await shot(p, name + "-guardas")
    await walk(p, "x", 2760)
    await walk(p, "y", 2000)
    await aim(p, "chest:11")
    await p.keyboard.press("e")
    await wait(p, () => ec.market.opened.includes("chest:11"))
    await shot(p, name + "-saque")
    const drops = await p.evaluate(() => ec.market.ground.slice(-4))
    assert.equal(drops.filter((d) => d.kind === "item").length, 3)
    for (const [index, d] of drops.entries()) {
        await walk(p, "x", d.x)
        await walk(p, "y", d.y)
        await aim(p, d.id)
        if (index % 2) await p.keyboard.press("e")
        else {
            await p.mouse.down()
            await p.mouse.up()
        }
        await wait(p, (id) => !ec.market.ground.some((d) => d.id === id), d.id)
    }
    await p.keyboard.press("i")
    await shot(p, name + "-mochila")
})
