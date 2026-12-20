const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, wait, shot } = require("./economyBrowser.cjs")
const { zone } = require("./inventoryCanvas.cjs")
process.env.PARTY_PREVIEW = "1"
test("Character, mapa e reinício no canvas", async (t) => {
    const [p] = await party(t, "touch-character")
    const key = (k) => p.keyboard.press(k),
        layer = (l) => wait(p, (l) => s.adventureHud.layer === l, l)
    assert.equal(await p.locator(".adventure-hud,.game-counters,.stick").count(), 0)
    await key("c")
    await layer("character")
    await shot(p, "hero")
    await key("Escape")
    // The expanded map owns the world click, while passive mouse aim still follows the pointer.
    await key("m")
    await p.mouse.move(443, 320)
    await wait(p, () => s.controls.cursor && s.minimap.full.visible)
    const pixels = await p.evaluate(() => {
        const map = s.minimap,
            tex = map.large,
            ctx = tex.context
        const bytes = ctx.getImageData(0, 0, tex.width, tex.height).data
        const width = s.layout.width,
            scale = tex.width / width
        let known = 0,
            leaked = 0
        for (let i = 3; i < bytes.length; i += 4) {
            if (!bytes[i]) continue
            const n = (i - 3) / 4,
                k = Math.floor(n / tex.width / scale) * width + Math.floor((n % tex.width) / scale)
            if (s.sight.explored[k]) known++
            else leaked++
        }
        return { known, leaked }
    })
    assert.ok(pixels.known > 0)
    assert.equal(pixels.leaked, 0)
    await key("Tab")
    await p.evaluate(() => {
        s.formation.configure("+grok")
        s.formation.configure("+grok")
        const w = s.economy.authority.players.get("local")
        w.inventory.push({ key: "belt", id: "i901" })
        s.economy.changed()
    })
    await wait(p, () => s.formation.view.rows.length === 3)
    await key("i")
    await zone(p, "ally:npc:2").tap()
    await zone(p, "bag:0").dragTo(zone(p, "gear:0"))
    await wait(p, () => ec.companions["npc:2"].equipped.length === 1)
    await zone(p, "character").tap()
    await layer("character")
    await zone(p, "item:i901").tap()
    await shot(p, "grok")
    await zone(p, "ally:npc:1").tap()
    await key("c")
    await layer("bag")
    assert.equal(await p.evaluate(() => s.inventoryHud.model.focus), "npc:1")
    await key("c")
    await p.evaluate(() => s.formation.configure("clear"))
    await wait(p, () => s.adventureHud.panel.selected === h.id)
    await key("Escape")
    await key("Escape")
    await layer("world")
    const cost = await p.evaluate(() => {
        const press = (code) => window.dispatchEvent(new KeyboardEvent("keydown", { code, cancelable: true }))
        const resources = () => [s.textures.getTextureKeys().length, s.adventureHud.panel.root.length, s.events.listenerCount("postupdate")]
        const times = { KeyC: [], KeyM: [] }
        let warm
        for (let i = 0; i < 21; i++) {
            for (const code of Object.keys(times)) {
                const start = performance.now()
                press(code)
                press(code)
                times[code].push(performance.now() - start)
            }
            if (!i) warm = resources()
        }
        const initial = press("Tab"),
            cross = press("Tab")
        press("KeyC")
        const inSheet = press("Tab")
        press("KeyC")
        return { warm, end: resources(), initial, cross, inSheet, median: Object.values(times).map((a) => a.sort((a, b) => a - b)[10]) }
    })
    t.diagnostic(JSON.stringify(cost))
    assert.deepEqual(cost.end, cost.warm)
    assert.ok(!cost.initial && !cost.cross && cost.inSheet)
    for (const [width, height] of [
        [1920, 1080],
        [1280, 720],
        [960, 540],
        [390, 844],
        [390, 568],
        [390, 540],
        [844, 390],
        [568, 320],
    ]) {
        await p.setViewportSize({ width, height })
        await wait(p, (w) => s.scale.width === w, width)
        await zone(p, "map").tap()
        await layer("map")
        await shot(p, `map-${width}-${height}`)
        await zone(p, "close-map").tap()
        await layer("world")
        await key("c")
        await shot(p, `sheet-${width}-${height}`)
        await key("c")
    }
    for (const [a, b] of [
        ["m", "Tab"],
        ["Tab", "m"],
        ["m", "m"],
        ["Tab", "Tab"],
        ["Tab", "Escape"],
    ]) {
        await p.keyboard.down(a)
        await p.keyboard.down(a)
        await p.keyboard.up(a)
        await layer("map")
        await p.keyboard.down("d")
        await wait(p, () => s.encounter.command.moveX > 0)
        await p.keyboard.up("d")
        await key(b)
        await layer("world")
    }
    await p.evaluate(() => (window.previousHud = s.adventureHud))
    await key("Escape")
    await zone(p, "Voltar ao menu").tap()
    await zone(p, "Cancelar").tap()
    await layer("menu")
    await zone(p, "Reiniciar encontro").tap()
    await zone(p, "Confirmar").tap()
    await wait(p, () => s.adventureHud && previousHud !== s.adventureHud && s.adventureHud.layer === "world")
    assert.ok(await p.evaluate(() => !previousHud.root.scene && previousHud.pointer.abort.signal.aborted))
    assert.equal(await zone(p, "lives").innerText(), "1")
    assert.ok((await zone(p, "hero").innerText()).includes(await p.evaluate(() => `${Math.ceil(h.health)}/${Math.ceil(h.maxHealth)} (100%)`)))
})
