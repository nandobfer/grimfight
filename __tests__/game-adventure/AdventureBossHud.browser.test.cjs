const test = require("node:test")
const assert = require("node:assert/strict")
const { party, click, wait, shot } = require("./economyBrowser.cjs")

test("PV do Rei Esqueleto e contadores simultâneos em retrato", async (t) => {
    process.env.EXPEDITION_PREVIEW = "1"
    const [p] = await party(t, "touch-boss")
    await click(p, /Antessala/i)
    await wait(p, () => s.geometry.interaction.near?.bounds.gate)
    await p.keyboard.press("e")
    await click(p, /^Enfrentar$/i)
    await p.setViewportSize({ width: 390, height: 568 })
    const boss = p.getByText(/Rei Esqueleto · Fase/).locator("..")
    await boss.waitFor()
    await shot(p, "boss-mobile")
    assert.match(await boss.innerText(), /\d+ \/ \d+/)
    const panel = await boss.boundingBox()
    const counters = p.locator(".game-counters > div")
    assert.equal(await counters.count(), 3)
    for (const counter of await counters.all()) {
        const r = await counter.boundingBox()
        assert.match(await counter.innerText(), /\d/)
        assert.ok(r.y + r.height <= panel.y && r.x >= 0 && r.x + r.width <= 390)
    }
})
