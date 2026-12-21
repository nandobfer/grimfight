const { test } = require("node:test")
const { party, shot } = require("./economyBrowser.cjs")
process.env.A09_PREVIEW = "1"
const equipment = {
    jadis: "shojin",
    statikk: "guinsoo",
    vania: "deathblade",
    banguela: "rabadon",
    reno: "guinsoo",
    freud: "infinityedge",
    rokmora: "warmog",
    yue: "shojin",
    robilton: "nashor",
    lucio: "archangelstaff",
    nala: "jeweledgauntlet",
    maricuri: "rabadon",
}
test("A09: combate em movimento", async (t) => {
    const [p] = await party(t, "solo")
    for (const n of (process.env.HEROES || "jadis statikk vania banguela reno freud rokmora yue robilton lucio nala maricuri").split(" ")) {
        await p.evaluate(async (n) => {
            window.bus = (await import("/src/game/tools/EventBus.ts")).EventBus
            bus.emit("a08-hero", n)
        }, n)
        await p.waitForFunction((n) => window.h?.name === n && s.view && s.combatClock.nowMs > 0, n)
        await p.evaluate((key) => {
            const command = (op, id = "") => s.economy.submit({ op, id })
            command("debug")
            command("spawn", key)
            command("close")
            command("bag")
            const copy = s.economy.current.wallet.inventory.find((i) => i.key === key)
            if (!copy) throw Error("Falha ao criar " + key)
            command("equip", copy.id)
            command("close")
            if (![...h.items].some((i) => i.key === key)) throw Error("Falha ao equipar " + key)
        }, equipment[n])
        await p.evaluate(require("./a09Impacts.cjs"))
        await p.evaluate(() => {
            for (const u of s.enemyTeam.getChildren()) if (u.active) u.health = u.maxHealth = 10000
            bus.emit("party-preview", "fight")
            if (h.name === 'reno') {
                h.attacksCount = 4
                h.showCharge()
            }
            bus.emit("party-preview", "resource")
        })
        await p.waitForTimeout(550)
        for (let i = 0; i < 6; i++) {
            const point = await p.evaluate(() => {
                const d = (t) => Math.hypot(t.x - h.x, t.y - h.y),
                    u = s.enemyTeam
                        .getChildren()
                        .filter((u) => u.active)
                        .sort((a, b) => d(a) - d(b))[0],
                    r = s.game.canvas.getBoundingClientRect()
                return [r.x + (r.width * (u.x - s.view.x)) / s.view.width, r.y + (r.height * (u.y - s.view.y)) / s.view.height]
            })
            await p.mouse.move(...point)
            await p.keyboard.press(i % 2 ? "a" : "d", { delay: 100 })
            await p.waitForTimeout(700)
            if (i === 1) await shot(p, n)
            await p.evaluate(() => {
                if (!s.flushSave()) throw Error(s.expedition.saveError)
            })
        }
        t.diagnostic(n + JSON.stringify(await p.evaluate(() => impacts.filter((i) => i.id === h.id).map(i=>[i.source,i.kind,i.rendered]))))
        await p.waitForFunction(() => impacts.some(i=>i.id===h.id && i.kit && i.rendered && i.at>0),null,{timeout:15000})
    }
})
