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
            const traits = await p.evaluate(() => {
                const { zones } = s.adventureHud.panel
                if (zones.some(z=>z.name==='move'||z.name==='aim')) return []
                const obstacles = zones.filter(z => ["member", "map", "interact", "hero", "debug", "menu", "chest"].includes(z.name))
                return s.formation.view.traits.filter(t => t.stage).map(t => {
                    const r = zones.find(z => z.name === "trait:" + t.name)
                    if (!r || r.x < 0 || r.y < 0 || r.x+r.width > s.scale.width || r.y+r.height > s.scale.height) return false
                    const clear = obstacles.every(b => r.x+r.width <= b.x || b.x+b.width <= r.x || r.y+r.height <= b.y || b.y+b.height <= r.y)
                    obstacles.push(r)
                    return clear
                })
            })
            assert.ok(traits.length > 0 && traits.every(Boolean), `${width}x${height}: ${JSON.stringify(traits)}`)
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
})
