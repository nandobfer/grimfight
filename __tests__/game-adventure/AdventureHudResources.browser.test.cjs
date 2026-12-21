const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, wait, shot } = require("./economyBrowser.cjs")
const { zone } = require("./inventoryCanvas.cjs")

process.env.PARTY_PREVIEW = "1"
test("Recursos individuais, escudo, cura e grupo completo por toque", async (t) => {
    const [p] = await party(t, "touch-resources")
    const checkHealth = async () => {
        await wait(p, () => {
            const hp = Math.ceil(h.health),
                max = Math.ceil(h.maxHealth)
            return s.adventureHud.panel.texts.some((t) => t.visible && t.text === `${hp}/${max} (${Math.round((hp / max) * 100)}%)`)
        })
        assert.equal(await zone(p, "lives").innerText(), "1")
        return (await zone(p, "hero").innerText()).match(/\d+\/\d+ \(\d+%\)/)[0]
    }
    const full = await checkHealth()
    await p.evaluate(() => {
        const cast = h.startCastingAbility
        h.startCastingAbility = function () {
            const before = this.mana
            cast.call(this)
            window.manaCast = [before, this.maxMana, this.mana]
            this.startCastingAbility = cast
        }
    })
    await wait(p, () => {
        const { mana, capacity } = s.adventureHud.view
        return (
            mana > 0 &&
            mana < capacity &&
            s.adventureHud.panel.texts.some((t) => t.visible && t.text === `${mana}/${capacity} (${Math.round((mana / capacity) * 100)}%)`)
        )
    })
    await p.evaluate(() => h.takeDamage(h.maxHealth * 0.4, s.enemyTeam.getChildren()[0], "true"))
    const partial = await checkHealth()
    assert.notEqual(full, partial)
    await p.evaluate(() => h.gainShield(h.maxHealth / 5))
    await wait(p, () => s.adventureHud.view.shield > 0)
    assert.equal(await checkHealth(), partial)
    await shot(p, "shield")
    await p.evaluate(() => h.heal(h.maxHealth))
    assert.equal(await checkHealth(), full)
    await p.waitForFunction(() => window.manaCast && s.adventureHud.view.mana === 0, null, { timeout: 90000 })
    const [before, capacity, after] = await p.evaluate(() => manaCast)
    assert.equal(before, capacity)
    assert.equal(after, 0)
    assert.ok((await zone(p, "hero").innerText()).includes(`0/${capacity} (0%)`))
    await p.evaluate(() => {
        s.formation.configure("fill")
        s.formation.npc.get(1).unit.takeDamage(100, s.enemyTeam.getChildren()[0], "true")
    })
    await wait(p, () => s.formation.view.rows.length === 6)
    for (const [width, height] of [
        [1920, 1080],
        [1366, 768],
        [1280, 720],
        [960, 540],
        [390, 844],
        [390, 568],
        [390, 540],
        [320, 568],
        [844, 390],
        [568, 320],
        [524, 320],
    ]) {
        await p.setViewportSize({ width, height })
        await wait(p, ([w, h]) => s.adventureHud.layout.w === w && s.adventureHud.layout.h === h, [width, height])
        await shot(p, `group-${width}-${height}`)
        if (width === 390 && height === 540) await zone(p, "debug").waitFor()
        {
            const pill = await p.evaluate(() => {
                const { zones } = s.adventureHud.panel
                const obstacles = [...zones.filter(z => ["member", "map", "interact", "hero", "debug", "menu", "floor", "lives", "gold"].includes(z.name)), ...s.inventoryHud.zones]
                const r = zones.find(z => z.name === "traits")
                const clear = !!r && obstacles.every(b => r.x+r.width <= b.x || b.x+b.width <= r.x || r.y+r.height <= b.y || b.y+b.height <= r.y)
                const inside = !!r && r.x >= 0 && r.y >= 0 && r.x+r.width <= s.scale.width && r.y+r.height <= s.scale.height
                const active = s.formation.view.traits.filter(t => t.stage).length
                const label = s.adventureHud.panel.texts.some(t => t.visible && t.text === `Traits · ${active}`)
                return { clear, inside, label, active, list: zones.some(z => z.name.startsWith("trait:")), hint: r?.hint }
            })
            assert.ok(pill.clear && pill.inside && pill.label && pill.active > 0 && !pill.list, `${width}x${height}: ${JSON.stringify(pill)}`)
            if ((width === 390 && height === 568) || width === 1366) {
                const select = () => (width === 1366 ? zone(p, "traits").click() : zone(p, "traits").tap())
                await select()
                await wait(p, () => s.adventureHud.zones.some(z => z.name === "traits-panel"))
                await shot(p, `traits-${width}-${height}`)
                const list = await p.evaluate(() => {
                    const { zones, texts } = s.adventureHud.panel
                    const panel = zones.find(z => z.name === "traits-panel")
                    const rows = zones.filter(z => z.name.startsWith("trait:"))
                    const shown = texts.filter(t => t.visible).map(t => t.text)
                    const first = s.formation.view.traits.find(t => t.name === rows[0]?.name.slice(6))
                    const inside = rows.every(r => r.x >= panel.x && r.y >= panel.y && r.x + r.width <= panel.x + panel.width && r.y + r.height <= panel.y + panel.height)
                    return { rows: rows.length, inside, effect: !!first && shown.join(" ").replace(/\s+/g, " ").includes(first.effect.split(" ").slice(0, 3).join(" ")) }
                })
                assert.ok(list.rows > 0 && list.inside && list.effect, JSON.stringify(list))
                await select()
                await wait(p, () => !s.adventureHud.zones.some(z => z.name === "traits-panel" || z.name.startsWith("trait:")))
            }
        }
        const cards = await p.evaluate(() => {
            const { zones, texts } = s.adventureHud.panel
            return s.formation.view.rows.map((row) => {
                const r = zones.find((z) => z.ally === row.id)
                const bars = texts.filter(
                    (t) => t.visible && t.text.endsWith("%)") && t.x >= r.x && t.x < r.x + r.width && t.y >= r.y && t.y < r.y + r.height,
                )
                const expected = (n, max) => `${n}/${max} (${Math.round((n * 100) / max)}%)`
                const unit = s.formation.ally(row.id)
                const view = unit === h ? s.adventureHud.view : row
                return {
                    actual: bars.map((t) => t.text),
                    expected: [expected(view.hp, view.max), ...(unit.baseMaxMana ? [expected(view.mana, unit.maxMana)] : [])],
                    fits: bars.every(
                        (t) =>
                            t.displayWidth <= r.width &&
                            t.displayHeight >= 10 &&
                            t.x + t.displayWidth / 2 <= r.x + r.width &&
                            t.y + t.displayHeight / 2 <= r.y + r.height,
                    ),
                }
            })
        })
        for (const card of cards) {
            assert.deepEqual(card.actual, card.expected)
            assert.ok(card.fits, `${width} ${JSON.stringify(card)}`)
        }
    }
    await p.setViewportSize({ width: 390, height: 844 })
    await p.evaluate(() => {
        const u = s.formation.npc.get(2).unit
        window.fallenId = u.id
        u.takeDamage(u.health + u.shield + 1e6, s.enemyTeam.getChildren()[0], "true")
    })
    await wait(p, () => s.formation.view.rows.find(r => r.id === fallenId)?.state === "Caído")
    await shot(p, "fallen-390-844")
    const down = await p.evaluate(() => {
        const { zones, texts } = s.adventureHud.panel
        const r = zones.find(z => z.ally === fallenId && z.name.startsWith("party:"))
        const within = o => o.visible && o.x >= r.x && o.x <= r.x + r.width && o.y >= r.y && o.y <= r.y + r.height
        const row = s.formation.view.rows.find(a => a.id === fallenId)
        return {
            texts: texts.filter(within).map(t => t.text),
            expected: `0/${row.max} (0%)`,
            grey: s.adventureHud.panel.icons.filter(within).map(i => i.texture.key),
        }
    })
    assert.ok(down.texts.includes(down.expected), JSON.stringify(down))
    assert.ok(down.texts.every(t => t.endsWith("%)")), JSON.stringify(down))
    assert.ok(down.grey.length === 1 && down.grey[0].endsWith("-grey"), JSON.stringify(down))
})
