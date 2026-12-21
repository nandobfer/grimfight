const { test } = require("node:test")
const { party, shot } = require("./economyBrowser.cjs")
process.env.A09_PREVIEW = "1"
const pairs = ["jadis reno", "statikk vania", "yue banguela", "freud nala", "rokmora robilton", "lucio maricuri"]
for (const pair of pairs.filter((pair) => !process.env.PAIR || pair.startsWith(process.env.PAIR)))
    test(pair, async (t) => {
        const [a, b] = pair.split(" "),
            pages = await party(t, a, true, a, b),
            [p, q] = pages
        await p.evaluate(require("./a08Impacts.cjs"))
        await p.evaluate(async () => {
            const { EventBus } = await import("/src/game/tools/EventBus.ts")
            window.run = (x) => EventBus.emit("party-preview", x)
            for (const u of s.enemyTeam.getChildren()) if (u.active) u.health = u.maxHealth = 50000
            run("fight")
            run("resource")
        })
        await p.waitForTimeout(900)
        for (let k = 0; k < 26; k++) {
            await Promise.all(
                pages.map(async (page) => {
                    const point = await page.evaluate(() => {
                        const d = (u) => Math.hypot(u.x - h.x, u.y - h.y),
                            u = s.enemyTeam
                                .getChildren()
                                .filter((t) => t.active && t.visible)
                                .sort((a, b) => d(a) - d(b))[0],
                            r = s.game.canvas.getBoundingClientRect()
                        if (!u) return
                        return [r.x + (r.width * (u.x - s.view.x)) / s.view.width, r.y + (r.height * (u.y - s.view.y)) / s.view.height]
                    })
                    if (point) await page.mouse.move(...point)
                }),
            )
            await p.waitForTimeout(250)
            if (k === 3) await Promise.all(pages.map((page, i) => shot(page, a + "-" + i)))
            if (k >= 3 && (await p.evaluate(() => s.formation.humans.every(({ unit }) => impacts.some((i) => i.id === unit.id))))) break
        }
        t.diagnostic(
            JSON.stringify(
                await p.evaluate(() =>
                    s.party.map(({ unit: u, encounter: e }) => [
                        u.name,
                        u.target?.name,
                        e.command?.aimX,
                        e.command?.aimY,
                        impacts.filter((i) => i.id === u.id).map((i) => i.source),
                    ]),
                ),
            ),
        )
        await p.waitForFunction(() => s.formation.humans.every(({ unit }) => impacts.some((i) => i.id === unit.id)), null, {
            timeout: 3000,
        })
        const names = pairs[(pairs.indexOf(pair) + 1) % pairs.length].split(" ")
        await p.evaluate((names) => {
            for (const n of names) run("+" + n)
            run("fight")
            run("resource")
        }, names)
        await q.waitForFunction((ns) => ns.every((n) => [...s.formation.npc.values()].some((m) => m.unit.name === n)), names, {
            timeout: 9000,
        })
        await p.waitForFunction(() => [...s.formation.npc.values()].every(({ unit }) => impacts.some((i) => i.id === unit.id)), null, {
            timeout: 12000,
        })
    })
