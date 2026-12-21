const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, shot } = require("./economyBrowser.cjs")
process.env.A10_PREVIEW = "1"
test("A10: movimento, cura, invocações e ataques reais", async (t) => {
    const [p] = await party(t, "a10-solo")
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
        await p.evaluate((stance) => {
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
                return value
            }
            bus.emit("party-preview", "wound")
            bus.emit("party-preview", "fight")
            bus.emit("party-preview", "resource")
        }, stance)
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
            if (i >= 2 && await p.evaluate(() => h.name === 'dranho' ? result.damage > 0 : result.casts > 0)) break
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
        if ((stance && r.stance !== stance) || (name === "dranho" ? !r.damage : !r.casts)) failed.push(spec)
        if (["chichi", "zairon"].includes(name) && !r.summons) failed.push(spec + " invocação")
        if ((name === "melo" || spec === "helyna") && !r.healed) failed.push(spec + " cura")
        await p.keyboard.press("a", { delay: 200 })
    }
    assert.deepEqual(failed, [])
})
