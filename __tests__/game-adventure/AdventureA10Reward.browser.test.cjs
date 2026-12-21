const test = require("node:test")
const assert = require("node:assert/strict")
const { party, shot } = require("./economyBrowser.cjs")
process.env.A10_PREVIEW = "1"

test("Sorita: morte local com face 100 entrega um único artefato ao chão", async (t) => {
    const [page] = await party(t, "a10-artefato", false, "Sorita")
    const result = await page.evaluate(async () => {
        const { EventBus } = await import("/src/game/tools/EventBus.ts")
        const rewards = []
        const watch = (caster, outcome) => {
            if (caster === h && outcome.kind === "reward") rewards.push(outcome)
        }
        s.events.on("adventure-result", watch)
        const enemy = s.enemyTeam.getChildren().find((u) => u.active)
        EventBus.emit("party-preview", "destiny:100")
        EventBus.emit("party-preview", "fight")
        enemy.takeDamage(enemy.health + enemy.shield + 1, h, "true")
        s.events.off("adventure-result", watch)
        const authority = s.economy.authority
        const items = authority.market.ground.flatMap((d) => d.item ?? [])
        if (!s.flushSave()) throw Error(s.expedition.saveError)
        const save = JSON.parse(localStorage.getItem("grimfight:adventure:expedition:preview:a10"))
        return { rewards, items, dice: save.floor.economy.dice, artifacts: authority.loot.catalog.artifacts() }
    })
    assert.equal(result.rewards.length, 1)
    const [{ item, face }] = result.rewards
    assert.equal(face, 100)
    assert.ok(result.artifacts.includes(item.key))
    assert.notEqual(item.key, "sinergizer")
    assert.deepEqual(result.items.filter((i) => i.id === item.id), [item])
    assert.equal(result.dice.length, 1)
    t.diagnostic(JSON.stringify({ item, face, dice: result.dice }))
    await shot(page, "artefato")
})
