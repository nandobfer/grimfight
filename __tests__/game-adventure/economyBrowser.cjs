const assert = require("node:assert/strict")
const { chromium, firefox } = require("playwright-core")
const dir = process.env.ADVENTURE_SHOTS
const click = (p, name) => p.getByRole("button", { name, exact: typeof name === "string" }).click()
const shot = async (p, name) => {
    if (dir) {
        await p.waitForTimeout(500)
        await p.screenshot({ path: `${dir}/${name}.png` })
    }
}
const wait = (p, fn, arg) => p.waitForFunction(fn, arg)
async function party(t, name, coop = false) {
    const errors = []
    async function open(hash = "") {
        const engine = hash ? firefox : chromium
        const b = await engine.launch({
            args: hash ? [] : [process.env.WEBGL ? "--enable-unsafe-swiftshader" : "--disable-webgl"],
            firefoxUserPrefs: { "webgl.disabled": true },
        })
        const viewport = hash ? { width: 1280, height: 800 } : { width: +process.env.WIDTH || 1366, height: +process.env.HEIGHT || 768 }
        const p = await b.newPage({ viewport, recordVideo: dir ? { dir: "/tmp", size: viewport } : undefined })
        p.setDefaultTimeout(process.env.WEBGL ? 60000 : 20000)
        p.setDefaultNavigationTimeout(90000)
        p.on("pageerror", (e) => {
            console.error(e.stack)
            errors.push(e.message)
        })
        t.after(async () => {
            if (!t.passed) console.log(await p.locator("body").innerText())
            await p.close()
            if (dir) await p.video().saveAs(`${dir}/${name}${hash ? "-j2" : ""}.webm`)
            await b.close()
            assert.deepEqual(errors, [])
        })
        await p.route("https://fonts.googleapis.com/**", (r) => r.abort())
        await p.goto((process.env.PREVIEW_URL || "http://127.0.0.1:18180") + "/" + hash, { waitUntil: "domcontentloaded" })
        await p.evaluate(async () => {
            const { EventBus } = await import("/src/game/tools/EventBus.ts")
            EventBus.on("game-ready", (scene) => {
                window.s = scene
                window.h = s.hero
                s.graphicsQuality.setPreset("low")
            })
            EventBus.on("adventure-economy", (data) => (window.ec = data))
        })
        return p
    }
    const a = await open()
    await click(a, "Jogar")
    await click(a, "Aventura")
    await a.getByLabel("Seed", { exact: true }).fill("42")
    const pages = [a]
    if (coop) {
        await click(a, /Convidar amigos/i)
        const b = await open("#aventura=" + (await a.getByTestId("room").innerText()))
        pages.push(b)
        await wait(b, () => document.body.innerText.includes("J2"))
        await click(b, /Laherce/i)
        await click(b, /Estou pronto/i)
    }
    await click(a, /Iniciar aventura/i)
    await Promise.all(pages.map((p) => p.waitForFunction(() => window.ec && window.s && !s.loading && s.combatClock.nowMs > 0, null, { timeout: 90000 })))
    if (process.env.WEBGL) assert.equal(await a.evaluate(() => !!s.game.renderer.gl), true)
    t.diagnostic(
        JSON.stringify(
            await a.evaluate(() => ({
                config: s.settings,
                chests: [...s.economy.authority.chests],
                items: [...s.economy.authority.chests].map(([id, type]) => s.economy.authority.loot.roll(type, id)),
            })),
        ),
    )
    return pages
}
async function go(p, key) {
    await p.evaluate((key) => {
        const obj = s.economy.world.objects.get(key)
        if (!obj) throw Error("Missing " + key)
        s.party.forEach(({ unit }, i) => unit.teleportTo(obj.x + (i ? 30 : -30), obj.y + (obj.item ? 25 : key === "shop" ? 70 : -50)))
        s.view = undefined
    }, key)
    await p.waitForTimeout(750)
}
async function trade(t, name, reconnect) {
    const [a, b] = await party(t, name, true)
    async function measure() {
        if (!process.env.PROFILE) return
        t.diagnostic(
            JSON.stringify(
                await a.evaluate(async () => {
                    const pc = [...s.session.net.links.values()][0].pc
                    const bytes = async () => [...(await pc.getStats()).values()]
                        .filter((x) => x.type === "data-channel")
                        .reduce((sum, x) => sum + x.bytesSent, 0)
                    const initial = await bytes(),
                        start = performance.now(),
                        times = []
                    let tick = 0
                    const begin = () => (tick = performance.now()),
                        end = () => times.push(performance.now() - tick)
                    s.game.events.on("prestep", begin)
                    s.game.events.on("poststep", end)
                    await new Promise((r) => setTimeout(r, 3500))
                    s.game.events.off("prestep", begin)
                    s.game.events.off("poststep", end)
                    const duration = (performance.now() - start) / 1000
                    return {
                        panel: ec.panel,
                        fps: times.length / duration,
                        mean: times.reduce((x, y) => x + y, 0) / times.length,
                        p95: times.sort((x, y) => x - y)[Math.floor(times.length * 0.95)],
                        bytesPerSecond: ((await bytes()) - initial) / duration,
                    }
                }),
            ),
        )
    }
    await measure()
    const key = await a.evaluate(() => [...s.economy.authority.chests].find(([, type]) => type === "treasure")[0])
    await go(a, key)
    await Promise.all([a, b].map((p) => p.keyboard.press("e")))
    await wait(b, () => ec.market.ground.length >= 2)
    assert.equal(await b.evaluate(() => ec.wallet.gold), await a.evaluate(() => ec.wallet.gold))
    const drop = await a.evaluate(() => ec.market.ground[0])
    await go(a, drop.id)
    const use = (p, id) => p.evaluate((id) => s.economy.submit({ op: "use", id }), id)
    await Promise.all([a, b].map((p) => use(p, drop.id)))
    await wait(b, (id) => !ec.market.ground.some((x) => x.id === id), drop.id)
    await a.waitForTimeout(500)
    const owners = await Promise.all([a, b].map((p) => p.evaluate(() => ec.wallet.inventory.length)))
    assert.equal(owners[0] + owners[1], 1)
    const [owner, other] = owners[0] ? [a, b] : [b, a]
    await owner.keyboard.press("i")
    await owner.getByRole("dialog").getByRole("button").nth(4).click()
    await click(owner, "Soltar")
    await wait(other, (id) => ec.market.ground.some((x) => x.item.id === id), drop.item.id)
    const next = await other.evaluate((id) => ec.market.ground.find((x) => x.item.id === id).id, drop.item.id)
    assert.notEqual(next, drop.id)
    await go(a, next)
    await use(other, next)
    await wait(other, () => ec.wallet.inventory.length === 1)
    await other.keyboard.press("i")
    await other.getByRole("dialog").getByRole("button").nth(4).click()
    await click(other, "Equipar")
    await wait(other, () => ec.wallet.equipped.length === 1)
    for (const p of [a, b]) await p.keyboard.press("Escape")
    await go(a, "shop")
    for (const p of [a, b]) await p.keyboard.press("e")
    for (const p of [a, b]) await wait(p, () => ec.panel === "shop")
    await measure()
    if (!reconnect) {
        await Promise.all([a, b].map((p) => p.evaluate(() => s.economy.submit({ op: "buy", id: ec.market.offers[0].id }))))
        await wait(b, () => ec.market.offers[0].sold)
        await b.waitForTimeout(800)
        assert.equal(await a.evaluate(() => [...s.economy.authority.players.values()].flatMap((p) => p.inventory).length), 1)
        const x = await b.evaluate(() => h.x)
        await b.keyboard.press("Escape")
        await wait(b, () => !ec.panel)
        await b.keyboard.down("d")
        await wait(b, (x) => h.x > x + 20, x)
        await b.keyboard.up("d")
        assert.equal(await a.evaluate(() => ec.panel), "shop")
        await a.waitForTimeout(500)
    } else {
        // Disconnect immediately before delivery. The host never saw the request.
        const original = await b.evaluate(() => {
            const send = s.session.send
            s.session.send = function (kind, ...args) {
                if (kind !== "economy") return send.call(this, kind, ...args)
                this.send = send
                this.net.links.get("host").channels.get("state").close()
            }
            s.economy.submit({ op: "buy", id: ec.market.offers[0].id })
            return ec.wallet
        })
        await wait(a, () => !s.session.lobby.members[1].online)
        await wait(b, () => !s.session.deadline && ec.full && !ec.panel)
        assert.deepEqual(await b.evaluate(() => ec.wallet), original)
        assert.equal(await b.evaluate(() => ec.market.offers[0].sold), false)
        await b.keyboard.press("e")
        await wait(b, () => ec.panel === "shop")
        // Now interrupt the reply after the real transaction was committed.
        await a.evaluate(() => {
            const send = s.session.send
            s.session.send = function (kind, data, fast, to) {
                if (kind === "economy-state" && data.market.offers[0].sold) {
                    this.send = send
                    this.net.links.get(to).channels.get("state").close()
                    return
                }
                return send.call(this, kind, data, fast, to)
            }
        })
        await b.evaluate(() => s.economy.submit({ op: "buy", id: ec.market.offers[0].id }))
        await wait(a, () => !s.session.lobby.members[1].online)
        const before = await a.evaluate(() => s.economy.authority.players.get(s.session.lobby.members[1].id))
        assert.equal(before.inventory.length, original.inventory.length + 1)
        assert.equal(before.gold, original.gold - await a.evaluate(() => ec.market.offers[0].price))
        await a.evaluate(() =>
            s.enemyTeam
                .getChildren()
                .find((u) => u.active)
                .die(),
        )
        await wait(b, (g) => !s.session.deadline && ec.wallet.gold > g && ec.full, before.gold)
        const after = await b.evaluate(() => ec)
        assert.deepEqual(after.wallet.inventory, before.inventory)
        assert.deepEqual(after.wallet.equipped, before.equipped)
        assert.equal(after.panel, "")
        assert.ok(after.market.offers[0].sold)
        await b.keyboard.press("i")
        await wait(b, () => ec.panel === "bag")
        await b.waitForTimeout(750)
    }
}
module.exports = { party, click, wait, shot, go, trade }
