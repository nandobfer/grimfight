const test = require("node:test")
const assert = require("node:assert/strict")
const { party, click, wait, shot } = require("./economyBrowser.cjs")
const { zone } = require("./inventoryCanvas.cjs")

const bossText = p => p.evaluate(() => {
    const { boss } = s.adventureHud.layout
    return s.adventureHud.panel.texts.filter(t => t.visible && t.x - t.displayWidth/2 >= boss.x - 1 && t.x + t.displayWidth/2 <= boss.x + boss.width + 1 &&
        t.y >= boss.y && t.y <= boss.y + boss.height).map(t => t.text).join('\n')
})
test('A luta mostra só o nome e a barra do chefe; a derrota inclui o básico letal no dano', async t => {
    process.env.EXPEDITION_PREVIEW = '1'
    const [p] = await party(t, 'boss-damage', false, 'Vania')
    await click(p, /Antessala/i)
    await wait(p, () => s.geometry.interaction.near?.bounds.gate)
    await p.keyboard.press('e')
    await click(p, /^Enfrentar$/i)
    await wait(p, () => s.expedition.phase === 'battle')
    await p.evaluate(() => {
        h.shield = h.maxHealth * 100
        h.teleportTo(s.expedition.king.x + 45, s.expedition.king.y)
    })
    await wait(p, () => s.expedition.view.attack && s.expedition.view.bossDamage > 0)
    const fight = await p.evaluate(() => {
        const e = s.expedition.view
        const texts = s.adventureHud.panel.texts.filter(t => t.visible).map(t => t.text)
        return { attack: e.attack, texts, boss: s.adventureHud.zones.find(z => z.name === 'boss') }
    })
    assert.ok(fight.boss && !fight.boss.hint && !fight.boss.tap, JSON.stringify(fight.boss))
    for (const text of fight.texts) {
        assert.notEqual(text, fight.attack)
        assert.doesNotMatch(text, /Dano do chefe|^Fase [12]/)
    }
    // The floor boss is procedural: the bar shows the plan's own title.
    assert.equal(await bossText(p), await p.evaluate(() => s.expedition.plan.title))
    await shot(p, 'boss-fight')
    await p.evaluate(() => {
        const king = s.expedition.king
        const nextBasic = unit => {
            if (unit !== king) return
            s.events.off('adventure-attack', nextBasic)
            window.beforeBasic = s.expedition.boss.bossDamage.snapshot().damage[0].total
            h.shield = 0
            h.health = 1
        }
        s.events.on('adventure-attack', nextBasic)
    })
    await wait(p, () => s.adventureHud.panel.texts.some(t => t.visible && t.text === 'Expedição encerrada'))
    const result = await p.evaluate(() => ({
        before: window.beforeBasic,
        total: s.expedition.boss.bossDamage.snapshot().damage[0].total,
        labels: s.adventureHud.panel.texts.filter(t => t.visible).map(t => t.text),
    }))
    assert.ok(Number.isFinite(result.before))
    assert.ok(Math.abs(result.total - result.before - 1) < 1e-6)
    assert.ok(result.labels.includes(`Dano do chefe: ${Math.round(result.total)}`), JSON.stringify(result))
    await shot(p, 'boss-damage-defeat')
})

for (const [height, touch] of [[310,false],[310,true],[320,true],[375,true],[400,true],[447,true]]) test(`320 × ${height} (${touch?'toque':'mouse'}): barras legíveis dos cinco aliados contra o chefe do andar`, async (t) => {
    process.env.EXPEDITION_PREVIEW = "1"
    const [p] = await party(t, touch ? "touch-boss-group" : "mouse-boss-group")
    await p.evaluate(() => s.formation.configure("fill"))
    await wait(p, () => s.formation.view.rows.length === 6)
    await click(p, /Antessala/i)
    await wait(p, () => s.geometry.interaction.near?.bounds.gate)
    await p.keyboard.press("e")
    await click(p, /^Enfrentar$/i)
    await p.setViewportSize({ width: 320, height })
    await wait(p, h => s.adventureHud.layout.w === 320 && s.adventureHud.layout.h === h && s.adventureHud.layout.battle, height)
    await shot(p, `boss-group-320-${height}`)
    const cards = await p.evaluate(() => {
        const { zones, texts } = s.adventureHud.panel
        return zones.filter(z => z.name.startsWith("party:")).map(r => {
            const row = s.formation.view.rows.find(a => a.id === r.ally)
            const bars = texts.filter(t => t.visible && t.text.endsWith("%)") && t.x >= r.x && t.x < r.x+r.width && t.y >= r.y && t.y < r.y+r.height)
            return { expected: row.passive ? 1 : 2, bars: bars.map(t => ({ text: t.text, size: parseFloat(t.style.fontSize) * t.scaleX })) }
        })
    })
    assert.equal(cards.length, 5)
    for (const { bars, expected } of cards) {
        assert.equal(bars.length, expected)
        for (const bar of bars) assert.ok(bar.size >= 10, JSON.stringify(bar))
    }
    if (height <= 320) {
        const header = await bossText(p)
        assert.equal(header, await p.evaluate(() => s.expedition.plan.title))
        await p.evaluate(() => {
            // Every body of the lineage must fall (a Slime boss may have split).
            for (const u of s.expedition.group.lineage) if (u.active) u.takeDamage(u.health + u.shield + 1, h, "true")
        })
        await wait(p, () => s.expedition.flow.phase === "won" && s.adventureHud.panel.texts.some(t => t.visible && t.text.startsWith("Vitória!")))
        if (!touch) {
            await p.evaluate(() => {
                const c = s.expedition.center
                h.teleportTo(c.x, c.y - 180)
                s.view = undefined
            })
            await wait(p, () => s.adventureHud.panel.texts.some(t => t.visible && /^Descer para o andar .* · E$/.test(t.text)))
        }
        await shot(p, `victory-group-320-${height}-${touch?'touch':'mouse'}`)
        const result = await p.evaluate(() => {
            const { zones, texts } = s.adventureHud.panel
            const message = texts.find(t => t.visible && t.text.startsWith("Vitória!"))
            const damage = texts.find(t => t.visible && /^Dano do chefe: \d+$/.test(t.text))
            const bounds = [message,damage].map(t => ({x:t.x-t.displayWidth/2,y:t.y-t.displayHeight/2,width:t.displayWidth,height:t.displayHeight}))
            const intersects = (a,b) => a.x+a.width>b.x && b.x+b.width>a.x && a.y+a.height>b.y && b.y+b.height>a.y
            const occupied = zones.filter(z => ["hero", "member", "move", "aim", "interact", "map", "traits"].includes(z.name))
            const overlaps = occupied.filter(r => bounds.some(b => intersects(b,r)))
            if (intersects(...bounds)) throw Error('Dano sobre a recompensa')
            const feedback = s.adventureHud.inventory.feedback
            const button = occupied.find(r => r.name === "interact")
            const size = parseFloat(message.style.fontSize) * message.scaleX
            return { size, button, near: !!s.geometry.interaction.near, text: message.text, duplicate: feedback.visible && message.text.includes(feedback.text), names: occupied.map(r => r.name), overlaps: overlaps.map(r => r.name) }
        })
        const b = result.button
        assert.equal(!!b,result.near)
        if (b) assert.ok(b.x >= 0 && b.y >= 0 && b.width >= 44 && b.height >= (touch ? 44 : 30) && b.x + b.width <= 320 && b.y + b.height <= height, JSON.stringify(b))
        assert.match(result.text, /Escadaria ao norte/)
        assert.match(result.text, /Vitória! .*ouro · Nível/)
        assert.ok(result.size >= 11, JSON.stringify(result))
        assert.equal(result.duplicate, false)
        assert.equal(result.names.filter(n => n === "member").length, 5)
        for (const name of ["move", "aim"]) assert.ok(!result.names.includes(name))
        assert.deepEqual(result.overlaps, [])
        if (!touch) {
            assert.ok(b.y <= 278)
            await p.mouse.click(b.x + b.width / 2, b.y + 4)
            await wait(p, () => s.adventureHud.panel.zones.some(z => z.name === 'Descer'))
            await click(p, 'Descer')
            await wait(p, () => s.floor === 2)
        }
    }
})

test("PV do chefe do andar e contadores simultâneos em retrato", async (t) => {
    process.env.EXPEDITION_PREVIEW = "1"
    const [p] = await party(t, "touch-boss")
    await click(p, /Antessala/i)
    await wait(p, () => s.geometry.interaction.near?.bounds.gate)
    await p.keyboard.press("e")
    await click(p, /^Enfrentar$/i)
    // Layout-only scenario: keep the solo hero alive across inventory and viewport changes.
    await p.evaluate(() => { h.shield = h.maxHealth * 100 })
    await p.setViewportSize({ width: 320, height: 568 })
    await wait(p, () => s.scale.width === 320 && s.expedition.flow.phase === 'battle')
    const kingBox = await zone(p, 'boss').boundingBox()
    const mini = await zone(p, 'map').boundingBox()
    assert.ok(kingBox.y + kingBox.height <= mini.y)
    await wait(p, () => Math.abs(s.minimap.image.displayWidth * s.camera.zoom - s.adventureHud.layout.map.width) < 1)
    await p.touchscreen.tap(mini.x - 4, mini.y + 10)
    assert.equal(await p.evaluate(() => s.minimap.expanded), false)
    await zone(p, 'map').tap()
    await zone(p, 'close-map').tap()
    await p.setViewportSize({ width: 390, height: 568 })
    const boss = zone(p,'boss')
    await boss.waitFor()
    await shot(p, "boss-mobile")
    assert.equal(await bossText(p), await p.evaluate(() => s.expedition.plan.title))
    const panel = await boss.boundingBox()
    assert.equal(await zone(p, 'lives').innerText(), '1')
    for (const counter of ['floor','lives','gold'].map(key=>zone(p,key))) {
        const r = await counter.boundingBox()
        assert.match(await counter.innerText(), /\d/)
        assert.ok(r.y + r.height <= panel.y && r.x >= 0 && r.x + r.width <= 390)
    }
    await p.keyboard.press("i")
    const hero = zone(p,'hero')
    await hero.waitFor()
    const hud = await hero.boundingBox()
    const bag = await zone(p, "inventory").boundingBox()
    assert.ok(hud.y + hud.height <= bag.y, "O painel do herói deve terminar antes da mochila")
    const king = await boss.boundingBox()
    assert.ok(hud.x + hud.width <= king.x && king.y + king.height <= bag.y)
    await zone(p, "stats").tap()
    await zone(p, "info").waitFor()
    assert.equal(await p.evaluate(() => s.inventoryHud.model.selected), "stats")
    await shot(p, "boss-inventory")
    await zone(p, "close").tap()
    await wait(p, () => !ec.panel && !s.inventoryHud.opened)
    await p.evaluate(() => {
        document.documentElement.style.setProperty("--top", "44px")
        document.documentElement.style.setProperty("--bottom", "34px")
    })
    await p.setViewportSize({ width: 390, height: 600 })
    await wait(p, () => s.inventoryHud.height === 522)
    await p.keyboard.press("i")
    await hero.waitFor()
    await shot(p, "boss-safe-area")
    const chest = await zone(p, "chest").boundingBox()
    const target = await p.evaluate(r => document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.tagName, chest)
    assert.equal(target, "CANVAS")
    await zone(p, "chest").tap()
    await wait(p, () => !ec.panel && !s.inventoryHud.opened)
    await p.evaluate(() => {
        document.documentElement.style.setProperty("--top", "59px")
        s.economy.authority.players.get("local").equipped = [{ id: "blade", key: "deathblade" }]
        s.economy.changed()
    })
    await p.setViewportSize({ width: 390, height: 540 })
    await wait(p, () => s.inventoryHud.height === 447 && ec.wallet.equipped[0]?.id === "blade")
    await p.keyboard.press("i")
    await hero.waitFor()
    await zone(p, "gear:0").tap()
    assert.equal(await p.evaluate(() => s.inventoryHud.model.selected), "blade")
    await zone(p, "info").waitFor()
    await shot(p, "boss-gear-safe-area")
    await zone(p, "chest").tap()
    await wait(p, () => !ec.panel && !s.inventoryHud.opened)
    await p.evaluate(() => {
        document.documentElement.style.removeProperty("--top")
        document.documentElement.style.removeProperty("--bottom")
    })
    await p.setViewportSize({ width: 568, height: 320 })
    await wait(p, () => s.inventoryHud.width === 568 && s.inventoryHud.height === 320)
    await p.keyboard.press("i")
    await hero.waitFor()
    await zone(p, "gear:0").tap()
    await zone(p, "info").waitFor()
    const line = await p.evaluate(() => {
        const text = s.inventoryHud.panel.texts.find(t => t.visible && t.text.includes("Dano de ataque"))
        return text && { top: text.y - text.displayHeight / 2, bottom: text.y + text.displayHeight / 2 }
    })
    assert.ok(line && line.top >= 0 && line.bottom <= 320, JSON.stringify(line))
    const info = await zone(p, "info").boundingBox()
    const [left, right] = await Promise.all([hero.boundingBox(), boss.boundingBox()])
    assert.ok(left.y + left.height <= info.y && right.y + right.height <= info.y)
    assert.ok(left.x + left.width <= right.x || right.x + right.width <= left.x)
    assert.ok(info.x + info.width <= (await zone(p, "inventory").boundingBox()).x)
    await shot(p, "boss-gear-landscape")
    await zone(p, "chest").tap()
    await wait(p, () => !ec.panel && !s.inventoryHud.opened)
    assert.equal(await p.evaluate(() => s.expedition.flow.phase), "battle")
})
