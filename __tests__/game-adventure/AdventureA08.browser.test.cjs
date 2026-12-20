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
            for (const batch of [
                "mordred dracula rukia fandral",
                "ymir edno lalatina ragnaros",
                "arthas grok frank lizwan",
                "clover iago",
            ]) {
                const names = batch.split(" ")
                await p.evaluate(async (names) => {
                    const { EventBus } = await import("/src/game/tools/EventBus.ts")
                    const run = (a) => EventBus.emit("party-preview", a)
                    run("clear")
                    names.forEach((n) => run("+" + n))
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
                await Promise.all(pages.map((page, i) => shot(page, names.join("-") + "-" + i)))
            }
        }
        assert.equal(await p.evaluate(() => Number.isFinite(h.health) && Number.isFinite(h.x) && !s.loading), true)
    })
}
