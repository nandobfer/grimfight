const { test } = require("node:test")
const { party, wait, shot } = require("./economyBrowser.cjs")
const { zone } = require("./inventoryCanvas.cjs")
test("Dark Dungeon · 42", async (t) => {
    process.env.PARTY_PREVIEW = "1"
    const [p] = await party(t, "touch-route")
    const setup = (action) =>
        p.evaluate(async (action) => (await import("/src/game/tools/EventBus.ts")).EventBus.emit("party-preview", action), action)
    await setup("corridor")
    await wait(p, () => s.geometry.interaction.near?.label === "Abrir porta")
    await p.keyboard.press("e")
    await p.evaluate(() => {
        h.health *= 0.6
        h.gainShield(100)
        s.economy.authority.players.get("local").inventory.push({ key: "rod", id: "i901" })
        s.economy.changed()
    })
    await p.keyboard.down("d")
    t.diagnostic(
        JSON.stringify(
            await p.evaluate(async () => {
                const frames = []
                let last = performance.now()
                for (let i = 0; i < 90; i++) {
                    await new Promise(requestAnimationFrame)
                    const now = performance.now()
                    frames.push(now - last)
                    last = now
                }
                frames.sort((a, b) => a - b)
                return {
                    fps: 90000 / frames.reduce((a, b) => a + b),
                    median: frames[45],
                    p95: frames[85],
                    slow: frames.filter((f) => f > 33.4).length,
                    textures: s.textures.getTextureKeys().length,
                    objects: s.children.length,
                    post: s.events.listenerCount("postupdate"),
                }
            }),
        ),
    )
    await p.keyboard.up("d")
    await setup("gate")
    await wait(p, () => s.geometry.interaction.near === s.formation.recruit)
    await p.keyboard.press("e")
    await wait(p, () => ec.panel === "recruit")
    await shot(p, "recruit")
    if (await p.evaluate(() => !!s.adventureHud)) await zone(p, "Recrutar").click()
    else await p.getByRole("button", { name: "Recrutar" }).click()
    await wait(p, () => s.formation.npc.size === 1)
    await setup("fill")
    await shot(p, "group")
})
