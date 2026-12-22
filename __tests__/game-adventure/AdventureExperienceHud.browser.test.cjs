const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, wait, shot } = require("./economyBrowser.cjs")
const { zone } = require("./inventoryCanvas.cjs")

test("barra renderizada, evolução na ficha e checkpoint após falha", async (t) => {
    const [p] = await party(t, process.env.WEBGL ? "desktop-xp" : "touch-xp", false, "Megamin")
    const select = (name) => (process.env.WEBGL ? zone(p, name).click() : zone(p, name).tap())
    const read = () => p.evaluate(() => s.adventureHud.panel.texts.filter((t) => t.visible).map((t) => t.text))
    await p.evaluate(() => {
        const [enemy] = s.economy.sources.keys()
        enemy.takeDamage(enemy.maxHealth * 100, h, "true")
        s.formation.flushExperience()
        s.formation.join("grok", "local", undefined, undefined, 1)
        s.formation.recompose()
        s.economy.changed()
    })
    await wait(p, () => ec.formation.total > 0)
    const bar = await p.evaluate(async () => {
        const { requirement } = await import("/src/game/systems/Adventure/Expedition/AdventureExperience.ts")
        const { heroParts } = await import("/src/game/systems/Adventure/AdventureHudLayout.ts")
        const l = s.adventureHud.layout,
            r = l.hero,
            xp = heroParts(r, l.s).xp,
            row = Math.floor(xp.y - r.y + xp.height / 2)
        const expected = (xp.width * ec.formation.xp) / requirement(h.level)
        return new Promise((resolve) =>
            s.game.events.once("postrender", () => {
                const canvas = s.game.canvas,
                    ctx = canvas.getContext("2d")
                if (!ctx) return resolve({ expected })
                const pixels = ctx.getImageData(r.x, r.y + row, r.width, 1).data
                let width = 0
                for (let i = 0; i < pixels.length; i += 4)
                    if (pixels[i] === 229 && pixels[i + 1] === 181 && pixels[i + 2] === 82) width++
                resolve({ width, expected })
            }),
        )
    })
    t.diagnostic(JSON.stringify(bar))
    if (!process.env.WEBGL) assert.ok(Math.abs(bar.width - bar.expected) < 2)
    await p.keyboard.down("d")
    await shot(p, "movimento")
    await p.keyboard.up("d")
    await select("hero-sheet")
    await zone(p, "close-character").waitFor()
    const before = await read()
    assert.ok(before.some((x) => x.includes("XP:")))
    const progress = await p.evaluate(() => {
        const npc = s.formation.npc.get(1).unit
        for (const enemy of s.economy.sources.keys()) if (enemy.active) enemy.takeDamage(enemy.maxHealth * 100, npc, "true")
        s.formation.flushExperience()
        return s.formation.experience.snapshot()
    })
    await wait(p, (n) => s.adventureHud.panel.texts.some((t) => t.visible && t.text.includes("Nv. " + n)), progress.level)
    assert.ok((await read()).some((x) => x.includes(`XP: ${progress.xp}/`)))
    await shot(p, "heroi")
    await p.evaluate(() => {
        const z = s.adventureHud.zones.find((z) => z.ally === "npc:1")
        if (!z) throw Error(s.adventureHud.zones.map((z) => z.name).join(","))
        window.npcZone = z.name
    })
    await select(await p.evaluate(() => npcZone))
    await shot(p, "companheiro")
    assert.ok((await read()).some((x) => x.includes("Desde ingresso")))
    await p.setViewportSize({ width: 844, height: 390 })
    await shot(p, "paisagem")
    await zone(p, "close-character").click()
    const pending = await p.evaluate(() => {
        const original = Storage.prototype.setItem
        const key = "grimfight:adventure:expedition"
        let request
        try {
            Storage.prototype.setItem = function (k, v) {
                if (k !== key) return original.call(this, k, v)
                request = JSON.parse(v).experience
                throw Error("quota")
            }
            s.expedition.descend(2)
        } finally {
            Storage.prototype.setItem = original
        }
        return { request, raw: localStorage.getItem(key) }
    })
    assert.deepEqual(pending, { request: progress, raw: null })
    const next = await p.evaluate(() => {
        s.formation.join("grok", "local", "npc:1", undefined, 2)
        s.formation.prepareGroup()
        s.expedition.descend(2)
        const saved = JSON.parse(localStorage.getItem("grimfight:adventure:expedition"))
        return [saved.experience, saved.members[0].experience, saved.members[0].serial, saved.members[0].earned]
    })
    assert.deepEqual(next, [progress, { level: Math.max(1, progress.level - 1), xp: 0, total: 0 }, 2, undefined])
    await wait(p, () => s.floor === 2 && !s.loading && s.combatClock.nowMs > 0)
    assert.deepEqual(await p.evaluate(() => s.formation.experience.snapshot()), progress)
    assert.equal(await p.evaluate(() => s.events.listenerCount("experience-gained")), 1)
})
