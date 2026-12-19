const { chromium } = require("playwright-core")
const fs = require("node:fs")
const assert = require("node:assert/strict")
const themes = ["dark-dungeon", "infernal-throne", "frozen-cathedral", "forgotten-forest"]
process.chdir(__dirname)
async function run(b) {
    const p = await b.newPage({
        hasTouch: true,
        viewport: { width: 1280, height: 720 },
        recordVideo: { dir: ".", size: { width: 1280, height: 720 } },
    })
    p.setDefaultTimeout(60000)
    p.on("pageerror", (e) => console.error(e))
    await p.goto(process.env.PREVIEW_URL || "http://localhost:7613", { waitUntil: "domcontentloaded" })
    await p.evaluate(async () => {
        window.bus = (await import("/src/game/tools/EventBus.ts")).EventBus
        bus.on("game-ready", (s) => (window.s = s))
    })
    for (const name of ["Jogar", "Torre Infinita", "Masmorra"]) await p.getByRole("button", { name }).click()
    await p.locator("#arena-store").waitFor()
    await p.evaluate(async () => {
        const { arenas } = await import("/src/game/systems/Arena/ArenaPresets.ts")
        await new Promise((resolve) => {
            bus.once("game-ready", () => resolve())
            s.applyArena(arenas[2], true)
        })
    })
    await p.mouse.move(3, 3)
    await p.waitForTimeout(700)
    const shot = async (name) => p.screenshot({ path: `${name}.jpg`, quality: 95 })
    const measure = () =>
        p.evaluate(() => ({
            items: s.inventory.size,
            bench: s.playerTeam.bench.characters.length,
            gold: s.playerGold,
            units: s.playerTeam.getLength(),
            flying: s.inventoryBag.flying.size,
            open: s.inventoryBag.opened,
            frame: s.inventoryBag.bag.frame.name,
        }))
    await p.evaluate(() => {
        window.controls = [s.shopkeeper, s.tavern, s.inventoryBag.bag]
        window.deposits = []
        window.toggles = []
        bus.on("inventory-deposit", (e) => deposits.push(e.item.id))
        for (const key of ["toggle-store", "toggle-bench"]) bus.on(key, () => toggles.push(key))
        const atlas = s.textures.get("infernal-throne"),
            original = atlas.has,
            background = s.background
        atlas.has = function (key) {
            return key !== "chest-active2" && original.call(this, key)
        }
        try {
            s.applyArenaTheme({ theme: "infernal-throne", seed: 42 })
            throw Error("accepted incomplete chest")
        } catch (e) {
            if (!e.message.includes("chest-active2")) throw e
        } finally {
            atlas.has = original
        }
        if (background !== s.background || controls.some((o) => o.texture.key !== "dark-dungeon")) throw Error("partial swap")
    })
    for (const theme of themes) {
        if (theme !== themes[0]) {
            await p.getByLabel("Open debug menu").click()
            await p.locator("#arena-theme").selectOption(theme)
            await p.getByRole("button", { name: "Aplicar arena" }).click()
        }
        await p.mouse.move(3, 3)
        await p.waitForTimeout(900)
        assert.ok(await p.evaluate((theme) => controls.every((o) => o.active && o.texture.key === theme), theme))
        await shot("session-" + theme)
        for (const key of ["shopkeeper", "tavern"]) {
            const point = await p.evaluate((key) => s.grid.worldToReact(s[key].x, s[key].y), key)
            await p.mouse.move(point.x, point.y)
            await p.waitForTimeout(500)
        }
    }
    const before = await measure()
    async function drag(key) {
        const { start, end } = await p.evaluate((key) => {
            const u = s.playerTeam.getChildren().find((u) => u.items.size > 0 || u.items.length > 0)
            if (!u) throw Error("Missing equipped unit")
            return { start: s.grid.worldToReact(u.boardX, u.boardY - 8), end: s.grid.worldToReact(s[key].x, s[key].y) }
        }, key)
        await p.mouse.move(start.x, start.y)
        await p.mouse.down()
        await p.mouse.move(end.x, end.y, { steps: 15 })
        await p.waitForTimeout(400)
        await shot(`drop-${key}`)
        await p.mouse.up()
        await p.waitForFunction(
            () => s.inventoryBag.flying.size === 0 && s.inventoryBag.bag.frame.name === (s.inventoryBag.opened ? "chest-active5" : "chest-active0"),
        )
        await p.waitForTimeout(400)
    }
    await drag("tavern")
    const stored = await measure()
    assert.equal(stored.bench, before.bench + 1)
    assert.equal(stored.items, before.items + 1)
    assert.equal(stored.flying, 0)
    const chest = await p.evaluate(() => s.grid.worldToReact(s.inventoryBag.bag.x, s.inventoryBag.bag.y))
    await p.touchscreen.tap(chest.x, chest.y)
    await p.waitForTimeout(500)
    await shot("open")
    assert.ok((await measure()).open)
    await drag("shopkeeper")
    const sold = await measure()
    assert.ok(sold.gold > stored.gold && sold.open)
    assert.equal(sold.items, stored.items + 1)
    assert.equal(sold.units, before.units - 2)
    assert.deepEqual(await p.evaluate(() => [toggles.length, deposits.length, new Set(deposits).size]), [0, 2, 2])
    await p.touchscreen.tap(chest.x, chest.y)
    await p.waitForTimeout(700)
    await p.evaluate(() => {
        const bag = s.inventoryBag
        const items = [...s.inventory].slice(0, 2)
        for (const item of items) bag.flyToBag(item, bag.deliveryPoint())
        s.applyArenaTheme({ theme: "frozen-cathedral", seed: 71 })
        if (bag.flying.size !== 2 || bag.bag.texture.key !== "frozen-cathedral") throw Error("lost deliveries")
        bag.open()
    })
    await p.waitForFunction(() => !s.inventoryBag.flying.size && s.inventoryBag.bag.frame.name === "chest-active5")
    assert.equal((await measure()).items, sold.items)
    await shot("deliveries")
    await p.evaluate(() => s.requestStartRound())
    await p.waitForFunction(() => s.state === "fighting" && !s.inventoryBag.opened && s.inventoryBag.bag.frame.name === "chest-active0")
    await p.waitForTimeout(1800)
    const movie = p.video()
    await p.close()
    fs.renameSync(await movie.path(), "interactions.webm")
    fs.writeFileSync("actions.json", JSON.stringify({ before, stored, sold }, null, 2) + "\n")
}
chromium.launch().then(async (b) => {
    try {
        await run(b)
    } finally {
        await b.close()
    }
})
