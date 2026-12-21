const test = require("node:test")
const assert = require("node:assert/strict")
const { party, wait, shot, click } = require("./economyBrowser.cjs")
process.env.EXPEDITION_PREVIEW = "1"
process.env.DUNGEON_SIZE = "Pequena"
const coop = !!process.env.LOCAL_SIGNAL
const seed = process.env.DUNGEON_SEED
for (const [theme, label, recommended] of process.env.A12 ? [
    ['infernal-throne','Trono Infernal','415'], ['necropolis','Necrópole','20']
] : [
    ["frozen-cathedral", "Catedral Congelada"],
    ["forgotten-forest", "Floresta Esquecida"],
]) {
    test(label, async (t) => {
        process.env.DUNGEON_THEME = label
        if (recommended) process.env.DUNGEON_SEED = seed || recommended
        const id = theme + (coop ? "-dupla" : "-solo")
        const pages = await party(t, id, coop, "Maximus"),
            p = pages[0]
        // Every participant materializes the host's procedural boss.
        const boss = await p.evaluate(() => s.expedition.plan)
        for (const page of pages)
            assert.deepEqual(await page.evaluate(() => [s.settings.theme, s.expedition.ruler.name, s.expedition.plan]), [theme, boss.monster, boss])
        await p.keyboard.down("d")
        await p.waitForTimeout(650)
        await p.keyboard.up("d")
        await shot(p, id + "-entrada")
        await p.evaluate(() => {
            const { x, y } = s.economy.layout.shop
            h.teleportTo(x, y + 64)
        })
        await wait(p, () => s.geometry.interaction.near?.key === "shop")
        await p.keyboard.press("e")
        await wait(p, () => ec.panel === "shop")
        await shot(p, id + "-loja")
        await p.keyboard.press("Escape")
        await wait(p, () => !ec.panel)
        await p.evaluate(() => {
            const { x, y } = s.economy.layout.chests[0]
            h.teleportTo(x, y + 48)
        })
        await wait(p, () => s.geometry.interaction.near?.verb === "Abrir")
        await p.keyboard.press("e")
        await wait(p, () => ec.market.opened.length)
        await shot(p, id + "-bau")
        await p.evaluate(() => {
            const { x, y } = s.formation.recruit
            h.teleportTo(x, y)
        })
        await wait(p, () => s.geometry.interaction.near === s.formation.recruit)
        await p.keyboard.press("e")
        await wait(p, () => !!ec.formation.offer)
        const hire = await p.evaluate(() => ec.formation.offer)
        await shot(p, id + "-candidato")
        await click(p, "Recrutar")
        await wait(p, () => s.formation.npc.size === 1 && !ec.panel)
        await click(p, /Antessala/i)
        await wait(p, () => s.geometry.interaction.near?.bounds.gate)
        await p.keyboard.press("e")
        for (const page of pages) await click(page, coop ? "Estou pronto" : "Enfrentar")
        for (const page of pages) await wait(page, () => s.expedition.phase === "battle")
        await wait(p, () => s.expedition.boss.strike?.kind === 1)
        if (boss.monster === 'lich') {
            for (const page of pages) await wait(page, () => s.enemyTeam.minions.getChildren().some(u=>u.master===s.expedition.ruler))
        }
        await Promise.all(pages.map((page, i) => shot(page, id + "-aviso-" + i)))
        await p.evaluate(() => {
            for (const k of s.expedition.group.lineage)
                if (k.active) {
                    k.health = 0
                    k.die()
                }
        })
        await wait(p, () => s.expedition.phase === "won" && s.expedition.gate.open)
        if (boss.monster === 'lich') for (const page of pages) await wait(page,()=>!s.enemyTeam.minions.getChildren().some(u=>u.master===s.expedition.ruler))
        await p.evaluate(() => {
            const c = s.expedition.center
            h.teleportTo(c.x, c.y - 180)
        })
        await wait(p, () => s.geometry.interaction.near?.id === -500)
        await p.keyboard.press("e")
        for (const page of pages) await click(page, coop ? "Estou pronto" : "Descer")
        for (const page of pages) await wait(page, (theme) => s.floor === 2 && s.settings.theme === theme && s.combatClock.nowMs > 0, theme)
        const observe = (page) =>
            page.evaluate(async () => {
                ;(await import("/src/game/tools/EventBus.ts")).EventBus.on("game-ready", (scene) => (window.s = scene))
            })
        await shot(p, id + "-descida")
        await p.reload({ waitUntil: "domcontentloaded" })
        await observe(p)
        for (const name of ["Jogar", "Aventura"]) await click(p, name)
        if (coop) {
            await click(p, /Reunir grupo/i)
            const room = await p.getByTestId("room").innerText(),
                q = pages[1]
            await q.goto("about:blank")
            await q.goto(process.env.PREVIEW_URL + "/?preview=expedition#aventura=" + room, { waitUntil: "domcontentloaded" })
            await observe(q)
            await wait(q, () => document.body.innerText.includes("J2"))
            await click(q, /Laherce/i)
            await click(q, /Estou pronto/i)
            await click(p, /Iniciar aventura/i)
        } else await click(p, /Continuar sozinho/i)
        for (const [i, page] of pages.entries()) {
            await page.waitForFunction(
                ([theme, hire, n]) =>
                    window.s?.floor === 2 &&
                    s.settings.theme === theme &&
                    s.party.length === n &&
                    s.playerTeam.getChildren().some((u) => u.active && u.name === hire) &&
                    s.combatClock.nowMs > 0,
                [theme, hire, pages.length],
                { timeout: 90000 },
            )
            await shot(page, id + "-retomada-" + i)
        }
        if (coop && theme === "forgotten-forest") {
            // Replay a transition on a real guest, before the host acknowledges its input.
            const result = await pages[1].evaluate(
                () =>
                    new Promise((resolve) => {
                        const r = s.replication,
                            apply = r.applyWorld
                        r.applyWorld = function (f) {
                            const u = r.local.unit,
                                i = r.actors.indexOf(u),
                                row = f.actors.find((a) => a[0] === i)
                            if (!row || f.full) return apply.call(r, f)
                            r.applyWorld = apply
                            const [, x, y] = row
                            row[10] = false
                            u.setPosition(x + 10, y)
                            r.prediction.push({ sequence: row[11] + 1, x: 10, y: 0 })
                            apply.call(r, { ...f, risks: [[i, false, true]] })
                            const fixed = u.x === x && u.y === y && u.rooted
                            apply.call(r, { ...f, risks: [] })
                            resolve([fixed, u.x === x && u.y === y && !u.rooted])
                        }
                    }),
            )
            assert.deepEqual(result, [true, true])
        }
    })
}
