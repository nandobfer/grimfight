const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, wait, shot } = require("./economyBrowser.cjs")

test("visibilidade, animação, coleta e reconstrução do chão", async (t) => {
    const [p] = await party(t, process.env.WEBGL ? "webgl" : "canvas")
    const frames = await p.evaluate(() => {
        const e = s.economy
        for (const [index, drop] of [
            { kind: "gold", amount: 7 },
            { kind: "item", item: { key: "rod", id: "test1" } },
            { kind: "item", item: { key: "deathblade", id: "test2" } },
        ].entries())
            e.authority.put(drop, { x: h.x + (index - 1) * 78, y: h.y + 56 })
        e.changed()
        const w = e.world
        window.objects = ec.market.ground.map((d) => w.objects.get(d.id))
        return objects.map((o) => o.base.frame.name)
    })
    await wait(p, (frames) => objects.every((o, i) => o.base.visible && o.image.visible && o.base.frame.name !== frames[i]), frames)
    await shot(p, process.env.WEBGL ? "loot-webgl" : "loot-canvas")
    assert.deepEqual(
        await p.evaluate(() => {
            const w = s.economy.world
            w.draw([])
            const hidden = objects.every((o) => !o.base.visible && !o.image.visible)
            const textures = objects.map((o) => o.base.texture.key)
            w.sync({ ...ec.market, ground: [] })
            const clean = objects.every((o) => !o.image.scene && !o.base.scene && !s.geometry.interaction.elements.includes(o))
            w.sync(ec.market, true)
            return { hidden, clean, textures }
        }),
        { hidden: true, clean: true, textures: ["fx-adventure-gold-pile", "fx-adventure-loot-beam-silver", "fx-adventure-loot-beam-gold"] },
    )
    await require("./economyRoute.cjs").aim(p, await p.evaluate(() => ec.market.ground.find((d) => d.kind === "gold").id))
    await p.keyboard.press("e")
    await wait(p, () => ec.wallet.gold === 7 && ec.market.ground.length === 2)
})
