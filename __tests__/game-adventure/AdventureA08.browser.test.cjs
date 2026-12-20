const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, shot } = require("./economyBrowser.cjs")
process.env.A08_PREVIEW = "1"
for (const name of (
    process.env.HEROES || "mordred lizwan grok arthas frank dracula rukia ymir lalatina fandral ragnaros clover iago edno"
).split(" ")) {
    test(name, async (t) => {
        const pages = await party(t, name, !!process.env.LOCAL_SIGNAL, name)
        const [p] = pages
        assert.equal(await p.evaluate(() => h.name), name)
        await p.evaluate(() => {
            window.casts = 0
            h.on("cast", () => window.casts++)
        })
        await p.locator("summary").filter({ hasText: "Prévia · Grupo" }).click()
        await p.getByText("Sala aberta", { exact: true }).click()
        await p.getByText("Completar recurso", { exact: true }).click()
        await p.locator("summary").filter({ hasText: "Prévia · Grupo" }).click()
        const point = await p.evaluate(() => {
            const t = s.enemyTeam.getChildren().find((u) => u.active),
                r = s.game.canvas.getBoundingClientRect()
            return [r.x + (r.width * (t.x - s.view.x)) / s.view.width, r.y + (r.height * (t.y - s.view.y)) / s.view.height]
        })
        await p.mouse.move(...point)
        if (!["grok", "frank", "iago", "ragnaros"].includes(name)) await p.waitForFunction(() => window.casts > 0, null, { timeout: 10000 })
        await p.keyboard.down("d")
        await p.waitForTimeout(350)
        await p.keyboard.up("d")
        await p.waitForTimeout(1600)
        await Promise.all(pages.map((page, i) => shot(page, name + "-" + i)))
        if (process.env.NPC_MATRIX) {
            assert.equal(pages.length, 2)
            await Promise.all(pages.map((page) => page.evaluate(require("./a08Impacts.cjs"))))
            for (const batch of [
                "mordred dracula rukia fandral",
                "ymir edno lalatina ragnaros",
                "arthas grok frank lizwan",
                "clover iago",
            ]) {
                const names = batch.split(" ")
                await Promise.all(
                    pages.map((page) =>
                        page.evaluate(() => {
                            visuals.length = impacts.length = tornadoes.length = 0
                            window.tempest = undefined
                        }),
                    ),
                )
                await p.evaluate(async (names) => {
                    const { EventBus } = await import("/src/game/tools/EventBus.ts")
                    const run = (a) => EventBus.emit("party-preview", a)
                    run("clear")
                    // Keep a real opponent alive long enough for every party member to attack.
                    const enemy = s.enemyTeam.getChildren().find((u) => u.active)
                    enemy.health = enemy.maxHealth = Math.max(enemy.maxHealth, 10000)
                    names.forEach((n) => run("+" + n))
                    if (names.includes("iago")) armTempest([...s.formation.npc.values()].find((n) => n.unit.name === "iago").unit)
                    run("fight")
                    run("resource")
                }, names)
                await Promise.all(
                    pages.map((page) =>
                        page.waitForFunction((ns) => ns.every((n) => [...s.formation.npc.values()].some((a) => a.unit.name === n)), names, {
                            timeout: 12000,
                        }),
                    ),
                )
                await p
                    .waitForFunction(() => [...s.formation.npc.values()].every(({ unit }) => impacts.some((i) => i.id === unit.id)), null, {
                        timeout: 15000,
                    })
                    .catch(async (e) => {
                        throw Error(
                            batch +
                                ": " +
                                JSON.stringify(
                                    await p.evaluate(() =>
                                        [...s.formation.npc.values()].map(({ unit }) => [
                                            unit.name,
                                            impacts.filter((i) => i.id === unit.id).length,
                                            unit.health,
                                        ]),
                                    ),
                                ) +
                                e,
                        )
                    })
                const key = {
                    mordred: "fx-shadow-step-arrival",
                    ymir: "fx-freezing-nova",
                    arthas: "poison_attack",
                    clover: "clover-dark-cleave",
                }[names[0]]
                const origins = await p.evaluate((k) => visuals.filter((v) => v.key === k), key)
                assert.ok(origins.length, key + ": anfitrião")
                await pages[1].waitForFunction(
                    (points) => points.some((a) => visuals.some((b) => a.key === b.key && Math.hypot(a.x - b.x, a.y - b.y) < 48)),
                    origins,
                    { timeout: 4000 },
                )
                t.diagnostic(batch + ": dano individual e " + key + " nos dois clientes")
                if (names.includes("iago")) {
                    await require("./a08Tempest.cjs")(p, pages[1])
                    t.diagnostic("Iago: Steel Tempest acertou o alvo alinhado e o tornado apareceu nos dois clientes")
                }
                await Promise.all(pages.map((page, i) => shot(page, names.join("-") + "-" + i)))
            }
        }
        assert.equal(await p.evaluate(() => Number.isFinite(h.health) && Number.isFinite(h.x) && !s.loading), true)
    })
}
