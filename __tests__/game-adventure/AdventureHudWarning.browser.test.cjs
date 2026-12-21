const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, wait } = require("./economyBrowser.cjs")

// Two real gate attempts under the same blocking condition: the warning fades after its duration,
// stays hidden on redraws and shows again on the next failed attempt.
test("aviso repetido do portão volta numa nova tentativa e não a cada redesenho", async (t) => {
    const [p] = await party(t, "gate-warning")
    const text = "Reanime os aliados ou aguarde a reconexão."
    const shown = () => p.evaluate((text) => s.adventureHud.panel.texts.some((t) => t.visible && t.text === text), text)
    const attempt = () =>
        p.evaluate(() => {
            // The participant counts as disconnected, the same branch as a fallen ally.
            s.expedition.online = () => false
            s.expedition.use(s.party[0], s.expedition.gate)
            return s.expedition.view.warned
        })
    const first = await attempt()
    await wait(p, (text) => s.adventureHud.panel.texts.some((t) => t.visible && t.text === text), text)
    assert.equal(await p.evaluate(() => s.expedition.phase), "explore")
    await wait(p, (text) => !s.adventureHud.panel.texts.some((t) => t.visible && t.text === text), text)
    // Redraws with the same publication keep the warning hidden.
    for (let i = 0; i < 3; i++) {
        await p.evaluate(() => {
            s.economy.changed()
            s.expedition.sync()
            s.adventureHud.draw()
        })
        assert.equal(await shown(), false)
    }
    assert.equal(await p.evaluate(() => s.expedition.view.warned), first)
    const second = await attempt()
    assert.ok(second > first, JSON.stringify({ first, second }))
    await wait(p, (text) => s.adventureHud.panel.texts.some((t) => t.visible && t.text === text), text)
    await p.evaluate(() => delete s.expedition.online)
})
