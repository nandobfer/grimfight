const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, click, wait, shot } = require("./economyBrowser.cjs")
process.env.DUNGEON_SEED = "12"
process.env.DUNGEON_SIZE = "Pequena"
process.env.EXPEDITION_PREVIEW = "1"
const coop = !!process.env.COOP
test("andar materializado sobrevive ao fechamento e retomada", async (t) => {
    const name = coop ? "dupla" : "solo"
    const pages = await party(t, name, coop, "Maximus"),
        [p, q] = pages
    const key = "grimfight:adventure:expedition:preview:expedition"
    const saved = () => p.evaluate((key) => JSON.parse(localStorage.getItem(key)), key)
    assert.ok((await saved())?.floor, await p.evaluate(() => s.expedition.saveError))
    await shot(p, name + "-entrada")
    await p.evaluate(() => {
        const treasure = s.layout.treasure
        const door = s.geometry.doors[treasure.door]
        door.activate()
        const { x, y } = treasure.chest
        s.party.forEach(({ unit }, i) => unit.teleportTo(x - 50 + i * 60, y + 35))
    })
    await wait(p, () => s.geometry.doors[s.layout.treasure.door].open)
    if (q) await wait(q, () => s.geometry.doors[s.layout.treasure.door].open)
    await shot(p, name + "-tesouro")
    if (q) await shot(q, "convidado-tesouro")
    await Promise.all(pages.map((page) => page.keyboard.press("e")))
    await wait(p, () => ec.market.opened.length === 1)
    if (q) await wait(q, () => ec.market.opened.length === 1)
    await shot(p, name + "-aberto")
    await p.evaluate(() => {
        const agents = s.groups.at(-1).agents
        agents[0].actor.health = 0
        agents[0].actor.die()
        agents[1].actor.health *= 0.5
        const pile = ec.market.ground.find((d) => d.kind === "gold")
        s.party.forEach(({ unit }, i) => unit.teleportTo(pile.x + i * 26, pile.y))
    })
    await Promise.all(pages.map((page) => page.keyboard.press("e")))
    await wait(p, () => ec.wallet.gold > 0)
    if (q) await wait(q, () => ec.wallet.gold > 0)
    await p.evaluate(() => {
        const shop = s.economy.world.objects.get("shop")
        s.party.forEach(({ unit }, i) => unit.teleportTo(shop.x + i * 35, shop.y + 60))
    })
    await p.keyboard.press("e")
    await wait(p, () => ec.panel === "shop")
    await p.evaluate(() => s.economy.submit({ op: "buy", id: ec.market.offers[0].id }))
    await wait(p, () => ec.market.offers[0].sold)
    await shot(p, name + "-compra")
    await p.keyboard.press("Escape")
    await wait(p, () => !ec.panel)
    await p.keyboard.press("Escape")
    p.on("dialog", (dialog) => dialog.accept())
    await click(p, /Voltar ao menu/i)
    await wait(p, () => document.body.innerText.includes("Jogar"))
    const before = await saved()
    t.diagnostic(`Bytes: ${Buffer.byteLength(JSON.stringify(before))}`)
    assert.equal(before.floor.economy.market.offers[0].sold, true)
    assert.equal(before.floor.actors.find((a) => a.id === "11:0").active, false)
    await Promise.all(
        pages.map(async (page) => {
            await page.goto(process.env.PREVIEW_URL + "/?preview=expedition")
            await page.reload()
            await page.evaluate(async () => {
                const { EventBus } = await import("/src/game/tools/EventBus.ts")
                EventBus.on("game-ready", (scene) => {
                    window.s = scene
                    window.h = scene.hero
                })
                EventBus.on("adventure-economy", (data) => (window.ec = data))
            })
            await click(page, "Jogar")
            await click(page, "Aventura")
        }),
    )
    if (!q) await click(p, /Continuar sozinho/i)
    else {
        await click(p, /Reunir/i)
        await q.getByLabel("Código da sala").fill(await p.getByTestId("room").innerText())
        await click(q, /Entrar com código/i)
        await wait(q, () => document.body.innerText.includes("J2"))
        await click(q, /Laherce/i)
        await click(q, /Estou pronto/i)
        await click(p, /Iniciar aventura/i)
    }
    for (const page of pages) {
        await wait(page, () => window.s && !s.loading && window.ec && ec.market.opened.length)
        const state = await page.evaluate(() => ({
            market: ec.market,
            wallet: ec.wallet,
            dead: s.groups.at(-1).agents[0].actor.active,
            open: s.geometry.doors[s.layout.treasure.door].open,
        }))
        assert.deepEqual(state.market, before.floor.economy.market)
        assert.equal(state.open, true)
        assert.equal(state.dead, false)
        assert.equal(state.wallet.gold, before.seats[pages.indexOf(page)].wallet.gold)
        await shot(page, page === p ? name + "-retomada" : "convidado-retomada")
    }
    const after = await saved()
    assert.equal(after.floor.actors.find((a) => a.id === "11:1").health, before.floor.actors.find((a) => a.id === "11:1").health)
    assert.deepEqual(after.seats, before.seats)
    assert.ok(after.floor.memory.length >= before.floor.memory.length)
})
