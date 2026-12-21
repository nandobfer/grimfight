const test = require("node:test")
const assert = require("node:assert/strict")
const { party, shot } = require("./economyBrowser.cjs")
process.env.A10_PREVIEW = "1"
process.env.LOCAL_SIGNAL = "1"
process.env.CHROMIUM_GUEST = "1"
test("A10: duas câmeras, invocações e grupos de NPCs", async (t) => {
    const pages = await party(t, "a10-coop", true, "Melo")
    const [host, guest] = pages
    await host.evaluate(() => {
        const session = s.replication.session
        const send = session.send.bind(session)
        const encoder = new TextEncoder()
        window.framesSent = []
        session.send = (kind, data, ...args) => {
            if (kind === "frame" && data.companions.length === 4) {
                const size = (value) => encoder.encode(JSON.stringify(value)).length
                framesSent.push([size(data), size({ special: data.special, forms: data.forms })])
            }
            return send(kind, data, ...args)
        }
        window.restoreSend = () => { session.send = send }
    })
    await Promise.all(
        pages.map((p) =>
            p.evaluate(() => {
                window.results = []
                s.events.on("adventure-result", (u, outcome) => results.push([u.name, outcome]))
            }),
        ),
    )
    for (const group of ["zairon chichi jacrost melisandre", "helyna silvia dranho saulo", "antonio rodolfo sorita melo"]) {
        const names = group.split(" ")
        await host.evaluate(async (names) => {
            const { EventBus } = await import("/src/game/tools/EventBus.ts")
            const run = (a) => EventBus.emit("party-preview", a)
            run("clear")
            const enemy = s.enemyTeam.getChildren().find((u) => u.active)
            enemy.health = enemy.maxHealth = 50000
            names.forEach((n) => run("+" + n))
            run("destiny:100")
            run("fight")
            run("wound")
            run("resource")
        }, names)
        await Promise.all(
            pages.map((p) =>
                p.waitForFunction((ns) => ns.every((n) => [...s.formation.npc.values()].some((v) => v.unit.name === n)), names),
            ),
        )
        if (names.includes("zairon")) {
            await guest.waitForFunction(() => s.replication.special.minions.size > 0)
            const remote = await guest.evaluate(() => [...s.replication.special.minions.values()].map((m) => m.unit))
            const local = await host.evaluate(() => s.playerTeam.minions.getChildren().map((m) => [m.id, m.name]))
            assert.ok(remote.some((m) => local.some(([id, name]) => id === m.id && name === m.name)))
        }
        await guest.keyboard.press("a", { delay: 250 })
        await host.waitForTimeout(1800)
        await Promise.all(pages.map((p, i) => shot(p, `grupo-${names[0]}-${i}`)))
        t.diagnostic(
            JSON.stringify(
                await host.evaluate(() =>
                    [...s.formation.npc.values()].map(({ unit: u }) => [u.name, u.health, u.mana, u.shield, u.target?.name]),
                ),
            ),
        )
    }
    await guest.waitForFunction(() => results.some(([, o]) => o.kind === "fate" && o.roll === 100))
    const [a, b] = await Promise.all(pages.map((p) => p.evaluate(() => results)))
    assert.deepEqual(b, a.slice(0, b.length))
    const sizes = await host.evaluate(() => {
        restoreSend()
        return framesSent
    })
    assert.ok(sizes.length > 0)
    const stats = (index) => ({
        mean: Math.round(sizes.reduce((sum, row) => sum + row[index], 0) / sizes.length),
        peak: Math.max(...sizes.map((row) => row[index])),
    })
    t.diagnostic(JSON.stringify({ samples: sizes.length, frameBytes: stats(0), specialAndFormsBytes: stats(1) }))
})
