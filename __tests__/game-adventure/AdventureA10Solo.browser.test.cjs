const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, shot } = require("./economyBrowser.cjs")
process.env.A10_PREVIEW = "1"
test("A10: movimento, cura, invocações e ataques reais", async (t) => {
    const [p] = await party(t, process.env.KITS === "saulo" ? "a10-gas" : "a10-solo")
    const failed = []
    const names =
        "zairon helyna chichi melo jacrost melisandre dranho silvia saulo antonio rodolfo sorita helyna:front helyna:middle chichi:back chichi:middle"
    for (const spec of (process.env.KITS || names).split(" ")) {
        const [name, stance] = spec.split(":")
        await p.evaluate(async (name) => {
            window.bus = (await import("/src/game/tools/EventBus.ts")).EventBus
            window.previous = h
            bus.emit("a08-hero", name)
        }, name)
        await p.waitForFunction((n) => window.h !== previous && window.h?.name === n && s.view && s.combatClock.nowMs > 0, name)
        await p.evaluate(async (stance) => {
            for (let i = 0; stance && h.stance !== stance && i < 2; i++) s.formation.changeStance(s.economy.local, h.id)
            window.result = { casts: 0, healed: 0, damage: 0, summons: 0 }
            h.on("cast", () => result.casts++)
            h.on("healed", (value) => (result.healed += value))
            const enemy = s.enemyTeam.getChildren().find((u) => u.active)
            enemy.health = enemy.maxHealth = 50000
            const hit = enemy.takeDamage.bind(enemy)
            enemy.takeDamage = (...args) => {
                const before = enemy.health
                const value = hit(...args)
                result.damage += before - enemy.health
                if (args[1] === h && args[2] === "poison" && args[5] === "Poison Gas") result.poison += before - enemy.health
                return value
            }
            bus.emit("party-preview", "wound")
            if (h.name === "saulo") {
                const { SAULO_GAS_RADIUS: radius } = await import("/src/game/creature/classes/SauloPoisonGas.ts")
                const { clearLine } = await import("/src/game/systems/Adventure/AdventureGeometry.ts")
                const other = s.enemyTeam.getChildren().find((u) => u.active && u !== enemy)
                const start = h.x
                const x = start + radius,
                    y = h.y
                // Thin partition parallel to the trail: both targets are within the same cloud radius.
                const wall = { x: start - radius * 2, y: y + radius / 3, width: radius * 6, height: 2 }
                const clear = h.control.clearLine.bind(h.control)
                h.control.clearLine = (a, b) => clear(a, b) && clearLine(a, b, [wall])
                for (const u of [enemy, other]) {
                    u.teleportTo(x, u === enemy ? y : y + radius / 2)
                    u.control.decide = () => u.stopMoving()
                    u.body.moves = false
                }
                const hp = other.health
                result.poison = 0
                const observe = () => {
                    if (h.x > x) result.crossed = true
                    result.coveredDamage = hp - other.health
                    if (
                        h
                            .gasState()
                            .clouds.some(
                                (c) =>
                                    c.x > start &&
                                    Math.hypot(c.x - x, c.y - y) < radius &&
                                    Math.hypot(c.x - other.x, c.y - other.y) < radius &&
                                    h.control.clearLine(c, enemy) &&
                                    !h.control.clearLine(c, other),
                            )
                    )
                        result.cloud = true
                    if ([...enemy.statusEffects].some((e) => e.user === h && e.abilityName === "Poison Gas")) result.dot = true
                }
                s.events.on("postupdate", observe)
                window.stopGasCheck = () => s.events.off("postupdate", observe)
            } else {
                bus.emit("party-preview", "fight")
            }
            bus.emit("party-preview", "resource")
        }, stance)
        if (name === "saulo") {
            await p.keyboard.down("d")
            try {
                await p.waitForFunction(() => result.crossed && result.cloud, null, { timeout: 10000 })
            } finally {
                await p.keyboard.up("d")
            }
            await p.waitForFunction(() => result.poison > 0 && result.dot)
            await p.evaluate(() => stopGasCheck())
        }
        await p.waitForTimeout(550)
        for (let i = 0; i < 10; i++) {
            await p.mouse.move(
                ...(await p.evaluate(() => {
                    const a = s.enemyTeam.getChildren().find((u) => u.active),
                        r = s.game.canvas.getBoundingClientRect()
                    return [r.x + ((a.x - s.view.x) * r.width) / s.view.width, r.y + ((a.y - s.view.y) * r.height) / s.view.height]
                })),
            )
            await p.waitForTimeout(450)
            if (i >= 2 && (await p.evaluate(() => (h.name === "dranho" ? result.damage > 0 : result.casts > 0)))) break
        }
        await shot(p, spec.replace(":", "-"))
        const r = await p.evaluate(() => ({
            ...result,
            stance: h.stance,
            resource: h.resourceType,
            summons: s.playerTeam.minions.countActive(),
            shield: h.shield,
        }))
        t.diagnostic(JSON.stringify({ spec, ...r }))
        if (name === "saulo") {
            assert.ok(r.crossed && r.cloud && r.dot && r.poison > 0 && r.damage > 0)
            assert.equal(r.coveredDamage, 0)
        }
        if ((stance && r.stance !== stance) || (name === "dranho" ? !r.damage : !r.casts)) failed.push(spec)
        if (["chichi", "zairon"].includes(name) && !r.summons) failed.push(spec + " invocação")
        if ((name === "melo" || spec === "helyna") && !r.healed) failed.push(spec + " cura")
        await p.keyboard.press("a", { delay: 200 })
    }
    assert.deepEqual(failed, [])
})
