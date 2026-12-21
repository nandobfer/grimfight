const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, click, wait, shot } = require("./economyBrowser.cjs")
const { zone } = require("./inventoryCanvas.cjs")
const controls = require("./touchControls.cjs")

process.env.EXPEDITION_PREVIEW = "1"
// Megamin with these companions activates at least eight traits; the assertion below checks the count.
const companions = ["lizwan", "frank", "fandral", "lucio", "silvia"]
const compose = (p) =>
    p.evaluate((names) => {
        s.formation.configure("clear")
        for (const name of names) s.formation.configure("+" + name)
        return [h.name, ...names]
    }, companions)

const protect = (p) =>
    p.evaluate(() => {
        for (const u of s.playerTeam.getChildren()) if (u.active) u.shield = u.maxHealth * 100
    })

test("HUD de combate com grupo completo e muitos traits em todos os formatos", async (t) => {
    const [p] = await party(t, "touch-hud-combat", false, "Megamin")
    const names = await compose(p)
    await wait(p, () => s.formation.view.rows.length === 6)
    const active = await p.evaluate(() => s.formation.view.traits.filter((t) => t.stage).length)
    t.diagnostic(JSON.stringify({ names, active }))
    assert.ok(active >= 8, `${active} traits ativos com ${names.join(", ")}`)
    // A trait that rises makes the pill blink briefly. Companions only rejoin outside the boss arena.
    await p.setViewportSize({ width: 390, height: 844 })
    const rejoin = await p.evaluate(async () => {
        const { synergies } = await import("/src/game/systems/Adventure/Party/AdventureTraits.ts")
        const names = s.formation.view.rows.map((r) => r.name)
        const stages = (list) => synergies(list).reduce((n, t) => n + t.stage, 0)
        // Removing this companion lowers a trait, so bringing it back raises one.
        const [id, entry] = [...s.formation.npc.entries()].find(([, n]) => stages(names.filter((x, i) => i !== names.indexOf(n.unit.name))) < stages(names))
        s.formation.configure("-" + id)
        return entry.unit.name
    })
    await wait(p, () => s.formation.view.rows.length === 5)
    await wait(p, () => s.adventureHud.blink.alpha === 0)
    await p.evaluate((name) => s.formation.configure("+" + name), rejoin)
    await wait(p, () => s.formation.view.rows.length === 6)
    await wait(p, () => s.adventureHud.blink.alpha > 0)
    await shot(p, "trait-blink-390-844")
    await wait(p, () => s.adventureHud.blink.alpha === 0)
    await click(p, /Antessala/i)
    await wait(p, () => s.geometry.interaction.near?.bounds.gate)
    await p.keyboard.press("e")
    await click(p, /^Enfrentar$/i)
    await wait(p, () => s.expedition.phase === "battle")
    await protect(p)
    const { hudAlpha } = await p.evaluate(async () => import("/src/game/systems/Adventure/AdventureHudLayout.ts").then((m) => ({ hudAlpha: m.hudAlpha })))
    for (const [width, height, label] of [
        [390, 844, "retrato"],
        [320, 568, "retrato"],
        [844, 390, "paisagem"],
        [568, 320, "paisagem"],
        [768, 1024, "tablet"],
        [1024, 768, "tablet"],
        [1366, 768, "desktop"],
        [1920, 1080, "desktop"],
    ]) {
        await p.setViewportSize({ width, height })
        await wait(p, ([w, h]) => s.adventureHud.layout.w === w && s.adventureHud.layout.h === h && s.adventureHud.layout.battle, [width, height])
        await protect(p)
        const state = await p.evaluate(() => {
            const { zones, texts, icons } = s.adventureHud.panel
            const within = (o, r) => o.visible && o.x >= r.x && o.x <= r.x + r.width && o.y >= r.y && o.y <= r.y + r.height
            const cards = zones.filter((z) => z.name.startsWith("party:"))
            const pill = zones.find((z) => z.name === "traits")
            const hero = zones.find((z) => z.name === "hero")
            const boss = zones.find((z) => z.name === "boss")
            const fixed = [hero, boss, pill, ...cards, ...zones.filter((z) => ["floor", "lives", "gold", "menu", "map"].includes(z.name))]
            const overlaps = []
            for (let i = 0; i < fixed.length; i++)
                for (let j = i + 1; j < fixed.length; j++) {
                    const a = fixed[i],
                        b = fixed[j]
                    if (a.x + a.width > b.x && b.x + b.width > a.x && a.y + a.height > b.y && b.y + b.height > a.y) overlaps.push([a.name, b.name])
                }
            return {
                cards: cards.length,
                sizes: [...new Set(cards.map((c) => `${c.width}x${c.height}`))],
                cardAlpha: [...new Set([...texts.filter((t) => cards.some((c) => within(t, c))), ...icons.filter((i) => cards.some((c) => within(i, c)))].map((o) => o.alpha))],
                heroAlpha: [...new Set(texts.filter((t) => within(t, hero)).map((t) => t.alpha))],
                bossAlpha: [...new Set(texts.filter((t) => within(t, boss)).map((t) => t.alpha))],
                pillAlpha: texts.find((t) => t.visible && t.text.startsWith("Traits · "))?.alpha,
                mapAlpha: s.minimap.image.alpha,
                inside: fixed.every((r) => r.x >= 0 && r.y >= 0 && r.x + r.width <= s.scale.width && r.y + r.height <= s.scale.height),
                overlaps,
            }
        })
        const context = `${width}x${height}: ${JSON.stringify(state)}`
        assert.equal(state.cards, 5, context)
        assert.equal(state.sizes.length, 1, context)
        assert.deepEqual(state.cardAlpha, [hudAlpha.secondary], context)
        assert.deepEqual(state.heroAlpha, [1], context)
        assert.deepEqual(state.bossAlpha, [1], context)
        assert.equal(state.pillAlpha, hudAlpha.secondary, context)
        assert.equal(state.mapAlpha, hudAlpha.battleMap, context)
        assert.ok(state.inside, context)
        assert.deepEqual(state.overlaps, [], context)
        await shot(p, `combat-${label}-${width}-${height}`)
    }
    // The open list stays fully opaque over the faded party.
    await p.setViewportSize({ width: 390, height: 844 })
    await wait(p, () => s.adventureHud.layout.w === 390)
    await zone(p, "traits").tap()
    await wait(p, () => s.adventureHud.zones.some((z) => z.name === "traits-panel"))
    const list = await p.evaluate(() => {
        const { zones, texts } = s.adventureHud.panel
        const panel = zones.find((z) => z.name === "traits-panel")
        const inside = texts.filter((t) => t.visible && t.x >= panel.x && t.x <= panel.x + panel.width && t.y >= panel.y && t.y <= panel.y + panel.height)
        return { rows: zones.filter((z) => z.name.startsWith("trait:")).length, alpha: [...new Set(inside.map((t) => t.alpha))], pages: zones.some((z) => z.name === "traits-next") }
    })
    assert.ok(list.rows > 0, JSON.stringify(list))
    assert.deepEqual(list.alpha, [1])
    await shot(p, "combat-traits-open-390-844")
    if (list.pages) {
        await zone(p, "traits-next").tap()
        await shot(p, "combat-traits-page-2-390-844")
    }
    // The list and its controls stay off the minimap, so × closes the list without opening the map.
    const apart = await p.evaluate(() => {
        const { zones } = s.adventureHud.panel
        const map = zones.find((z) => z.name === "map")
        const hits = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
        return zones.filter((z) => z.name.startsWith("traits-") && map && hits(z, map)).map((z) => z.name)
    })
    assert.deepEqual(apart, [])
    await zone(p, "traits-close").tap()
    await wait(p, () => !s.adventureHud.zones.some((z) => z.name === "traits-panel"))
    assert.equal(await p.evaluate(() => s.minimap.expanded), false)
    assert.equal(await p.evaluate(() => s.adventureHud.layer), "world")
    // The XP gain alert shows in the message area, away from the hero and the five party cards.
    await p.evaluate(() => s.events.emit("experience-gained", 25, 3))
    await wait(p, () => s.adventureHud.panel.texts.some((t) => t.visible && t.text.startsWith("+25 XP")))
    const gain = await p.evaluate(() => {
        const { zones, texts } = s.adventureHud.panel
        const label = texts.find((t) => t.visible && t.text.startsWith("+25 XP"))
        const b = { x: label.x - label.displayWidth / 2, y: label.y - label.displayHeight / 2, width: label.displayWidth, height: label.displayHeight }
        const hits = (a) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
        const covered = zones.filter((z) => /^(hero|boss|traits|map|floor|lives|gold|menu|party:)/.test(z.name) && hits(z)).map((z) => z.name)
        const crossed = texts.filter((t) => t !== label && t.visible && hits({ x: t.x - (t.originX ?? 0) * t.displayWidth, y: t.y - (t.originY ?? 0) * t.displayHeight, width: t.displayWidth, height: t.displayHeight })).map((t) => t.text)
        return { cards: zones.filter((z) => z.name.startsWith("party:")).length, covered, crossed }
    })
    assert.equal(gain.cards, 5, JSON.stringify(gain))
    assert.deepEqual(gain.covered, [], JSON.stringify(gain))
    assert.deepEqual(gain.crossed, [], JSON.stringify(gain))
    await shot(p, "combat-xp-gain-390-844")
    // With the bag and its Atributos inspector open, the alert moves to a spot the bag does not cover.
    await wait(p, () => !s.adventureHud.panel.texts.some((t) => t.visible && t.text.includes(" XP")))
    await p.setViewportSize({ width: 390, height: 540 })
    await wait(p, () => s.adventureHud.layout.w === 390 && s.adventureHud.layout.h === 540)
    await p.keyboard.press("i")
    await zone(p, "stats").tap()
    await zone(p, "info").waitFor()
    await p.evaluate(() => s.events.emit("experience-gained", 7, 0))
    await wait(p, () => s.adventureHud.panel.texts.some((t) => t.visible && t.text === "+7 XP"))
    const open = await p.evaluate(() => {
        const label = s.adventureHud.panel.texts.find((t) => t.visible && t.text === "+7 XP")
        const b = { x: label.x - label.displayWidth / 2, y: label.y - label.displayHeight / 2, width: label.displayWidth, height: label.displayHeight }
        const hits = (a) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
        const bag = s.inventoryHud.zones.filter((z) => ["inventory", "info", "shop"].includes(z.name))
        const hud = s.adventureHud.panel.zones.filter((z) => /^(hero|boss|traits|floor|lives|gold|party:)/.test(z.name))
        return { b, panels: bag.map((z) => z.name), covered: [...bag, ...hud].filter(hits).map((z) => z.name), inside: b.x >= 0 && b.y >= 0 && b.x + b.width <= 390 && b.y + b.height <= 540 }
    })
    assert.ok(open.panels.includes("info"), JSON.stringify(open))
    assert.deepEqual(open.covered, [], JSON.stringify(open))
    assert.ok(open.inside, JSON.stringify(open))
    await shot(p, "combat-xp-gain-bag-390-540")
    // Closing the bag keeps the alert where it is; a pad started under it pushes it away.
    await zone(p, "close").tap()
    await wait(p, () => !s.inventoryHud.opened)
    await p.evaluate(() => s.events.emit("experience-gained", 7, 0))
    const alert = () =>
        p.evaluate(() => {
            const label = s.adventureHud.panel.texts.find((t) => t.visible && t.text.endsWith(" XP"))
            if (!label) return
            const c = s.game.canvas.getBoundingClientRect(),
                k = c.width / s.scale.width
            const b = { x: label.x - label.displayWidth / 2, y: label.y - label.displayHeight / 2, width: label.displayWidth, height: label.displayHeight }
            return { b, client: { x: c.left + label.x * k, y: c.top + label.y * k } }
        })
    const before = await alert()
    assert.ok(before && Math.abs(before.b.y - open.b.y) < 1, JSON.stringify({ before, open }))
    const { send } = await controls(p)
    const finger = { id: 9, ...before.client }
    await send("touchStart", finger)
    await wait(p, () => !!s.controls.touch.bounds("move") || !!s.controls.touch.bounds("aim"))
    const during = await alert()
    const pads = await p.evaluate(() =>
        ["move", "aim"].map((n) => s.controls.touch.bounds(n)).filter(Boolean).map((r) => ({ x: r.left, y: r.top, width: r.width, height: r.height })),
    )
    await send("touchEnd", finger)
    assert.ok(during, "o aviso continua visível")
    const hits = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
    assert.ok(pads.length > 0, JSON.stringify(pads))
    assert.deepEqual(pads.filter((r) => hits(r, during.b)), [], JSON.stringify({ pads, during }))
})
