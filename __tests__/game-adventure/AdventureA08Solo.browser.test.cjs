const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, shot } = require("./economyBrowser.cjs")
process.env.A08_PREVIEW = "1"
test("A08: troca rápida, equipamento, movimento e combate com os 14 heróis", async (t) => {
    const [p] = await party(t, "solo")
    const names = "mordred lizwan grok arthas frank dracula rukia ymir lalatina fandral ragnaros clover iago edno".split(" ")
    const failures = []
    for (const name of names) {
        await p.evaluate(async (name) => {
            window.bus = (await import("/src/game/tools/EventBus.ts")).EventBus
            bus.emit("a08-hero", name)
        }, name)
        await p.waitForFunction((n) => window.h?.name === n && s.view && s.combatClock.nowMs > 0, name)
        await p.evaluate(() => {
            window.count = { casts: 0, hits: 0 }
            h.on("cast", () => count.casts++)
            h.on("afterAttack", () => count.hits++)
            bus.emit("party-preview", "fight")
            // Frost Strike can kill this skeleton before the first basic impact.
            if (h.name === "arthas") h.once("afterAttack", () => bus.emit("party-preview", "resource"))
            else bus.emit("party-preview", "resource")
        })
        await p
            .waitForFunction(
                () => Math.abs(s.view.x + s.view.width / 2 - h.x) < 35 && Math.abs(s.view.y + s.view.height / 2 - h.y) < 35,
                null,
                { timeout: 2200 },
            )
            .catch(() => {})
        async function aim() {
            const point = await p.evaluate(() => {
                const t = s.enemyTeam
                    .getChildren()
                    .filter((u) => u.active)
                    .sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y))[0]
                const r = s.game.canvas.getBoundingClientRect()
                return [r.x + (r.width * (t.x - s.view.x)) / s.view.width, r.y + (r.height * (t.y - s.view.y)) / s.view.height]
            })
            await p.mouse.move(...point)
        }
        await aim()
        await p.waitForTimeout(400)
        await shot(p, "solo-" + name)
        await aim()
        await p.waitForFunction(() => count.hits && (!h.baseMaxMana || count.casts), null, { timeout: 4200 }).catch(() => {})
        await p.keyboard.down("a")
        await p.waitForTimeout(220)
        await p.keyboard.up("a")
        const result = await p.evaluate(() => ({ name: h.name, ...count, mana: h.mana, health: h.health }))
        t.diagnostic(JSON.stringify(result))
        if (!result.hits || (!result.casts && !["frank", "grok", "iago"].includes(name))) failures.push(name)
        await p.getByRole("button", { name: "Equipamentos", exact: true }).click()
        await p.waitForFunction(() => h.items.size > 0)
    }
    assert.deepEqual(failures, [])
})
