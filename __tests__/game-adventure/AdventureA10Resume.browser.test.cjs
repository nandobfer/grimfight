const test = require("node:test")
const assert = require("node:assert/strict")
const { party, click, shot } = require("./economyBrowser.cjs")
process.env.A10_PREVIEW = "1"
test("A10: restaurar forma, mestre e invocação sem nova conjuração", async (t) => {
    const [p] = await party(t, "a10-retomada", false, "Helyna")
    await p.evaluate(async () => {
        const { EventBus } = await import("/src/game/tools/EventBus.ts")
        s.formation.changeStance(s.economy.local, h.id)
        for (const action of ["+zairon", "+jacrost", "+saulo", "fight", "resource"]) EventBus.emit("party-preview", action)
    })
    await p.waitForFunction(() => h.resourceType === "rage" && s.playerTeam.minions.countActive() > 0)
    const saved = await p.evaluate(() => {
        if (!s.flushSave()) throw Error(s.expedition.saveError)
        s.scene.pause()
        const state = JSON.parse(localStorage.getItem("grimfight:adventure:expedition:preview:a10")).floor
        return { actor: state.actors.find((a) => a.form), summon: state.actors.find((a) => a.summon) }
    })
    assert.ok(saved.actor.form.remaining > 0)
    await p.reload()
    await p.evaluate(async () => {
        const { EventBus } = await import("/src/game/tools/EventBus.ts")
        EventBus.on("game-ready", (scene) => {
            window.s = scene
            window.h = scene.hero
        })
    })
    for (const label of ["Jogar", "Aventura", /Continuar sozinho/i]) await click(p, label)
    await p.waitForFunction(() => window.h && window.s && !s.loading, null, { timeout: 90000 })
    const r = await p.evaluate(() => ({
        form: h.formState(),
        summons: s.playerTeam.minions.getChildren().map((m) => [m.id, m.name, m.master.id]),
    }))
    assert.equal(r.form.form, saved.actor.form.form)
    assert.ok(r.form.remaining <= saved.actor.form.remaining)
    assert.deepEqual(r.summons[0], [saved.summon.id, saved.summon.name, saved.summon.summon.owner])
    await shot(p, "retomada")
})
