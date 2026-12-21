const test = require("node:test")
const assert = require("node:assert/strict")
const { party, wait, shot, click } = require("./economyBrowser.cjs")
process.env.EXPEDITION_PREVIEW = "1"
process.env.DUNGEON_SIZE = "Pequena"
const coop = !!process.env.LOCAL_SIGNAL
for (const [theme, label, boss] of [
    ["frozen-cathedral", "Catedral Congelada", "glacial_guardian"],
    ["forgotten-forest", "Floresta Esquecida", "ancient_ent"],
]) {
    test(label, async (t) => {
        process.env.DUNGEON_THEME = label
        const id = theme + (coop ? "-dupla" : "-solo")
        const pages = await party(t, id, coop, "Maximus"),
            p = pages[0]
        for (const page of pages) assert.deepEqual(await page.evaluate(() => [s.settings.theme, s.expedition.ruler.name]), [theme, boss])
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
        await click(p, /Grupo completo/i)
        await click(p, /Antessala/i)
        await wait(p, () => s.geometry.interaction.near?.bounds.gate)
        await p.keyboard.press("e")
        for (const page of pages) await click(page, coop ? "Estou pronto" : "Enfrentar")
        for (const page of pages) await wait(page, () => s.expedition.phase === "battle")
        await wait(p, () => s.expedition.boss.strike?.kind === 1)
        await Promise.all(pages.map((page, i) => shot(page, id + "-aviso-" + i)))
        await p.evaluate(() => {
            const k = s.expedition.ruler
            k.health = 0
            k.die()
        })
        await wait(p, () => s.expedition.phase === "won" && s.expedition.gate.open)
        await p.evaluate(() => {
            const c = s.expedition.center
            h.teleportTo(c.x, c.y - 180)
        })
        await wait(p, () => s.geometry.interaction.near?.id === -500)
        await p.keyboard.press("e")
        for (const page of pages) await click(page, coop ? "Estou pronto" : "Descer")
        for (const page of pages) await wait(page, (theme) => s.floor === 2 && s.settings.theme === theme && s.combatClock.nowMs > 0, theme)
        if (!coop) {
            await p.reload()
            await p.evaluate(async () => {
                ;(await import("/src/game/tools/EventBus.ts")).EventBus.on("game-ready", (scene) => (window.s = scene))
            })
            for (const name of ["Jogar", "Aventura", /Continuar sozinho/i]) await click(p, name)
            await p.waitForFunction((theme) => window.s?.floor === 2 && s.settings.theme === theme, theme, { timeout: 90000 })
        }
    })
}
