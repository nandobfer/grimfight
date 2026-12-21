const { fillSeed, openTab } = require("./lobbyBrowser.cjs")
const assert = require("node:assert/strict")
const { chromium, firefox } = require("playwright-core")
const { travel, aim, contest } = require("./economyRoute.cjs")
const dir = process.env.ADVENTURE_SHOTS
const {zone,message}=require('./inventoryCanvas.cjs')
const click = async (p, name) => {
 const target=['Equipar','Remover','Soltar','Combinar','Recrutar','Recusar','Cancelar','Enfrentar','Descer','Continuar','Estou pronto','Voltar ao menu','Sair para o lobby','Reiniciar encontro','Trocar de herói','Nova partida','Open debug menu'].find(t=>typeof name==='string'?name===t:name.test(t))
 if(target&&await p.evaluate(()=>!!window.s?.adventureHud&&!s.economy.debugging))return zone(p,target==='Open debug menu'?'debug':target).click()
 return p.getByRole('button',{name,exact:typeof name==='string'}).click()
}
const shot = async (p, name) => {
    if (dir) {
        await p.waitForTimeout(500)
        await p.screenshot({ path: `${dir}/${name}.png` })
    }
}
const wait = (p, fn, arg) => p.waitForFunction(fn, arg)
async function party(t, name, coop = false, hero, guest) {
    const errors = []
    const relay = []
    async function open(hash = "") {
        const engine = hash && !process.env.CHROMIUM_GUEST && !process.env.COOP_WEBGL ? firefox : chromium
        const b = await engine.launch({
            executablePath: engine === firefox ? process.env.FIREFOX_PATH : process.env.CHROME_PATH,
            args: engine === firefox ? [] : [process.env.WEBGL ? "--enable-unsafe-swiftshader" : "--disable-webgl"],
            firefoxUserPrefs: { "webgl.disabled": true },
        })
        const viewport = engine === firefox ? { width: 1280, height: 800 } : { width: +process.env.WIDTH || 1366, height: +process.env.HEIGHT || 768 }
        const context = await b.newContext({ viewport, hasTouch: name.startsWith("touch"), recordVideo: dir ? { dir: "/tmp", size: viewport } : undefined })
        const p = await context.newPage()
        p.setDefaultTimeout(process.env.WEBGL || process.env.CHROMIUM_GUEST ? 60000 : 20000)
        p.setDefaultNavigationTimeout(90000)
        p.on("pageerror", (e) => {
            console.error(e.stack)
            errors.push(e.message)
        })
        t.after(async () => {
            if (!t.passed) console.log(await p.locator("body").innerText())
            await p.close()
            await context.close()
            if (dir) await p.video().saveAs(`${dir}/${name}${hash ? `-j${relay.indexOf(p) + 1}` : ""}.webm`)
            await b.close()
            assert.deepEqual(errors, [])
        })
        await p.route("https://fonts.googleapis.com/**", (r) => r.abort())
        if(process.env.LOCAL_SIGNAL && coop)await require('./partySignal.cjs')(p,relay)
        const query=process.env.A09_PREVIEW?'?preview=a09':process.env.A10_PREVIEW?'?preview=a10':process.env.A08_PREVIEW?'?preview=a08':process.env.EXPEDITION_PREVIEW?'?preview=expedition':process.env.PARTY_PREVIEW?'?preview=party'+(name==='shared'?'&shared':''):''
        await p.goto(hash.startsWith('http') ? hash : (process.env.PREVIEW_URL || "http://127.0.0.1:18180") + "/" + query + hash, { waitUntil: "domcontentloaded" })
        await p.evaluate(async (quality) => {
            const { EventBus } = await import("/src/game/tools/EventBus.ts")
            EventBus.on("game-ready", (scene) => {
                window.s = scene
                window.h = s.hero
                s.graphicsQuality.setPreset(quality)
            })
            EventBus.on("adventure-economy", (data) => (window.ec = data))
        }, process.env.PRESET || "low")
        return p
    }
    const a = await open()
    await click(a, "Jogar")
    await click(a, "Aventura")
    if (process.env.DUNGEON_THEME || process.env.DUNGEON_SIZE) await openTab(a, "Expedição")
    if(process.env.DUNGEON_THEME)await click(a,process.env.DUNGEON_THEME)
    if(process.env.DUNGEON_SIZE)await click(a,process.env.DUNGEON_SIZE)
    if (hero) await openTab(a, "Herói")
    if(hero)await click(a,new RegExp(hero,'i'))
    if (process.env.DUNGEON_SIZE) await openTab(a, "Expedição")
    if (process.env.DUNGEON_SIZE) await click(a, process.env.DUNGEON_SIZE)
    await fillSeed(a, process.env.DUNGEON_SEED || (coop ? "182" : "42"))
    const pages = [a]
    if (coop) {
        await openTab(a, "Grupo")
        await click(a, /Convidar amigos/i)
        let invite = "#aventura=" + (await a.getByTestId("room").innerText())
        if (process.env.A09_PREVIEW) {
            await a.evaluate(() => Object.defineProperty(navigator,'clipboard',{value:{writeText:async link=>{window.invite=link}}}))
            await click(a,'Copiar link')
            invite = await a.evaluate(()=>window.invite)
            assert.equal(new URL(invite).search,'')
        }
        const b = await open(invite)
        pages.push(b)
        await wait(b, () => document.body.innerText.includes("J2"))
        await click(b, guest ? new RegExp(guest,'i') : hero?.toLowerCase() === 'laherce' ? /Megamin/i : /Laherce/i)
        await click(b, /Estou pronto/i)
        for (let slot = 3; slot <= coop; slot++) {
            const c = await open("#aventura=" + (await a.getByTestId("room").innerText()))
            pages.push(c)
            await wait(c, n => document.body.innerText.includes(`J${n}`), slot)
            await click(c, slot === 3 ? /Megamin/i : /Vania/i)
            await click(c, /Estou pronto/i)
        }
    }
    await click(a, /Iniciar aventura/i)
    await Promise.all(
        pages.map((p) => p.waitForFunction(() => window.ec && window.s && !s.loading && s.combatClock.nowMs > 0, null, { timeout: 90000 })),
    )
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
        s.party.forEach(({ unit }, i) => unit.teleportTo(obj.x + (i ? 30 : -30), obj.y + (obj.drop ? 25 : key === "shop" ? 70 : -50)))
        s.view = undefined
    }, key)
    await p.waitForTimeout(750)
}
async function trade(t, name, reconnect) {
    process.env.DUNGEON_SIZE='Pequena'
    process.env.DUNGEON_SEED='12'
    const [a, b] = await party(t, name, true)
    async function measure() {
        if (!process.env.PROFILE) return
        t.diagnostic(
            JSON.stringify(
                await a.evaluate(async () => {
                    const pc = [...s.session.net.links.values()][0].pc
                    const bytes = async () =>
                        [...(await pc.getStats()).values()].filter((x) => x.type === "data-channel").reduce((sum, x) => sum + x.bytesSent, 0)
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
    await travel([a, b], false)
    await contest(a, b, "chest:11")
    await wait(b, () => ec.market.ground.length >= 2)
    assert.equal(await b.evaluate(() => ec.wallet.gold), await a.evaluate(() => ec.wallet.gold))
    const pile = await a.evaluate(() => ec.market.ground.find((d) => d.kind === "gold"))
    assert.equal(await a.evaluate(() => ec.wallet.gold), 0)
    await contest(a, b, pile.id)
    for (const page of [a, b]) await wait(page, (d) => ec.wallet.gold === Math.floor(d.amount / 2) && !s.economy.world.objects.has(d.id), pile)
    const drop = await a.evaluate(() => ec.market.ground.find((d) => d.kind === "item"))
    await contest(a, b, drop.id)
    await wait(b, (id) => !ec.market.ground.some((x) => x.id === id), drop.id)
    await a.waitForTimeout(500)
    const owners = await Promise.all([a, b].map((p) => p.evaluate(() => ec.wallet.inventory.length)))
    assert.equal(owners[0] + owners[1], 1)
    const [owner, other] = owners[0] ? [a, b] : [b, a]
    await owner.keyboard.press("i")
    await zone(owner,'bag:0').click()
    await click(owner, "Soltar")
    await wait(other, (id) => ec.market.ground.some((x) => x.item?.id === id), drop.item.id)
    const next = await other.evaluate((id) => ec.market.ground.find((x) => x.item?.id === id).id, drop.item.id)
    assert.notEqual(next, drop.id)
    await aim(other, next)
    await other.keyboard.press("e")
    await wait(other, (id) => ec.wallet.inventory[0]?.id === id, drop.item.id)
    await other.keyboard.press("i")
    await zone(other,'bag:0').click()
    await click(other, "Equipar")
    await wait(other, () => ec.wallet.equipped.length === 1)
    for (const p of [a, b]) await p.keyboard.press("Escape")
    for (const p of [a, b]) await wait(p, () => !ec.panel)
    await travel([a, b], true)
    const seven = await a.evaluate(() => {
        const e = s.economy,
            market = e.authority.market
        e.authority.put({ kind: "gold", amount: 7 }, e.world.place(h, market.ground))
        e.changed()
        return market.ground.at(-1).id
    })
    if (reconnect) {
        await Promise.all([contest(a, b, seven), ...[a, b].map((page) => message(page,'+3 ouro'))])
    } else {
        await b.keyboard.press("Escape")
        const resume = zone(b,'Continuar')
        await resume.waitFor()
        await aim(a, seven)
        await a.keyboard.press("e")
        await Promise.all([a, b].map((page) => message(page,'+3 ouro')))
        await resume.waitFor()
        assert.equal(await b.evaluate(()=>s.inventoryHud.icon.visible),false)
        await resume.click()
        await b.waitForFunction(()=>s.inventoryHud.icon.visible)
    }
    for (const page of [a, b]) {
        await wait(page, (balance) => ec.wallet.gold === balance, Math.floor(pile.amount / 2) + 3)
        await aim(page, "shop")
    }
    for (const p of [a, b]) await p.keyboard.press("e")
    for (const p of [a, b]) await wait(p, () => ec.panel === "shop")
    await measure()
    if (!reconnect) {
        await Promise.all([a, b].map((p) => zone(p,'offer:0').dragTo(zone(p,'bag:3'))))
        await wait(b, () => ec.market.offers[0].sold)
        await b.waitForTimeout(800)
        assert.equal(await a.evaluate(() => [...s.economy.authority.players.values()].flatMap((p) => p.inventory).length), 1)
        await b.keyboard.press("Escape")
        await wait(b, () => !ec.panel)
        const x = await a.evaluate(() => s.party[1].unit.x)
        // Lose the last movement commands and delay the bag request across several frames.
        await b.evaluate(() => {
            const send = s.session.send
            s.session.send = function (kind, ...args) {
                if (kind === "input") return
                if (kind !== "economy") return send.call(this, kind, ...args)
                this.send = send
                window.openBag = () => send.call(this, kind, ...args)
            }
        })
        await b.keyboard.down("d")
        await wait(b, () => s.replication.prediction.steps.some((step) => step.x > 0))
        await b.keyboard.press("i")
        await b.keyboard.up("d")
        await wait(b, (x) => window.openBag && s.economy.blocked && h.x === x, x)
        await b.evaluate(() => openBag())
        await wait(b, () => ec.panel === "bag")
        assert.equal(await b.evaluate(() => s.replication.prediction.steps.length), 0)
        await b.waitForTimeout(500)
        assert.equal(await b.evaluate(() => h.x), x)
        await b.keyboard.press("Escape")
        await wait(b, () => !ec.panel)
        await b.keyboard.down("a")
        await wait(a, (x) => s.party[1].unit.x < x - 20, x)
        await b.keyboard.up("a")
        assert.equal(await a.evaluate(() => ec.panel), "shop")
        await a.waitForTimeout(500)
    } else {
        const base = await a.evaluate(() => {
            s.economy.authority.players.get("host").inventory.push({ id: "fixture-titan", key: "titanresolve" })
            s.economy.broadcast()
            return h.scale
        })
        await zone(a,'fixture-titan').click()
        await click(a, "Equipar")
        await wait(a, () => ec.wallet.equipped.some((i) => i.id === "fixture-titan"))
        const grown = await a.evaluate(() => {
            const enemy = s.enemyTeam.getChildren()[0],
                initial = h.scale
            for (let n = 0; n < 100 && h.scale === initial; n++) h.takeDamage(1, enemy, "normal")
            return h.scale
        })
        assert.ok(grown > base)
        await wait(b, (size) => s.party[0].unit.scale === size, grown)
        // Disconnect immediately before delivery. The host never saw the request.
        const original = await b.evaluate(() => {
            const send = s.session.send
            s.session.send = function (kind, ...args) {
                if (kind !== "economy") return send.call(this, kind, ...args)
                this.send = send
                this.net.links.get("host").channels.get("state").close()
            }
            return ec.wallet
        })
        await zone(b,'offer:0').dragTo(zone(b,'bag:3'))
        await wait(a, () => !s.session.lobby.members[1].online)
        await b.evaluate(() => {
            s.party[0].unit.scale = s.party[0].unit.baseScale
        })
        await wait(b, () => !s.session.deadline && ec.full && !ec.panel)
        // Reconnection never grants a new combat window. Check the host deadline.
        const current = await a.evaluate(() => h.adventureCombat.fighting ? h.scale : h.baseScale)
        await wait(b, (size) => s.party[0].unit.scale === size, current)
        assert.deepEqual(await b.evaluate(() => ec.wallet), original)
        assert.equal(await b.evaluate(()=>Boolean(s.inventoryHud.pending || s.inventoryHud.dragging || s.inventoryHud.hint)),false)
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
        await zone(b,'offer:0').dragTo(zone(b,'bag:3'))
        await wait(a, () => !s.session.lobby.members[1].online)
        const before = await a.evaluate(() => s.economy.authority.players.get(s.session.lobby.members[1].id))
        assert.equal(before.inventory.length, original.inventory.length + 1)
        assert.equal(before.gold, original.gold - (await a.evaluate(() => ec.market.offers[0].price)))
        const remaining = await a.evaluate(() => {
            const e = s.economy,
                m = e.authority.market
            e.submit({ op: "close", id: "" })
            e.authority.put({ kind: "gold", amount: 7 }, e.world.place(h, m.ground))
            e.changed()
            e.submit({ op: "use", id: m.ground.at(-1).id })
            e.authority.reward("treasure", "reserved", e.access(h))
            e.changed()
            return m.ground
        })
        await wait(b, (g) => !s.session.deadline && ec.wallet.gold === g + 3 && ec.full, before.gold)
        assert.deepEqual(await b.evaluate(() => ec.market.ground), remaining)
        const after = await b.evaluate(() => ec)
        assert.deepEqual(after.wallet.inventory, before.inventory)
        assert.deepEqual(after.wallet.equipped, before.equipped)
        assert.equal(after.panel, "")
        assert.ok(after.market.offers[0].sold)
        assert.equal(await b.evaluate(()=>Boolean(s.inventoryHud.pending || s.inventoryHud.flight || s.inventoryHud.model.pair)),false)
        await wait(a, () => !h.adventureCombat.fighting)
        for (const page of [a, b]) await wait(page, (size) => s.party[0].unit.scale === size, base)
        await a.keyboard.press("i")
        await zone(a,'fixture-titan').click()
        await click(a, "Remover")
        for (const page of [a, b]) await wait(page, (size) => s.party[0].unit.scale === size, base)
        await b.keyboard.press("i")
        await wait(b, () => ec.panel === "bag")
        await b.waitForTimeout(750)
    }
}
module.exports = { party, click, wait, shot, go, trade }
