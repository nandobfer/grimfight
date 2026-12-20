const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, wait, shot } = require("./economyBrowser.cjs")
process.env.PARTY_PREVIEW = "1"
process.env.DUNGEON_SEED = "44"
test("dano real, retirada e devolução com mochila cheia", async (t) => {
    const [p] = await party(t, "gear")
    await p.evaluate(() => {
        s.formation.configure("+grok")
        const w = s.economy.authority.players.get("local")
        w.inventory.push({ id: "i301", key: "sword" })
        s.economy.changed()
        const u = s.formation.npc.get(1).unit
        u.attackLocked = u.moveLocked = u.manaLocked = true
        const target = (window.victim = s.enemyTeam.getChildren().find((e) => e.name === "skeleton"))
        target.attackLocked = target.moveLocked = target.manaLocked = true
        target.teleportTo(u.x + 48, u.y)
        target.control.spawn.origin = { x: target.x, y: target.y }
        target.control.spawn.patrol = [target.control.spawn.origin]
        target.control.invalidate()
    })
    await p.keyboard.press("i")
    await require('./inventoryCanvas.cjs').zone(p,'ally:npc:1').click()
    const hit = async () => {
        await wait(p, () => victim.active && victim.visible && !victim.shield)
        const result = await p.evaluate(() => {
            const u = s.formation.npc.get(1).unit,
                v = victim
            if (s.state !== "fighting" || !u.active || !v.active) throw Error("Combate inativo")
            const particles = () =>
                s.children.list
                    .filter((x) => x.visible && x.alpha > 0 && x.alive)
                    .flatMap((e) => e.alive.map((p) => ({ p, x: p.x + e.x, y: p.y + e.y })))
            const old = new Set(particles().map((o) => o.p)),
                shown = new Set(s.children.list.filter((o) => o.front && o.visible))
            const hp = v.health,
                time = s.combatClock.nowMs
            u.target = v
            // Equipment rebuilds attributes between the three comparisons.
            u.minDamageMultiplier = u.maxDamageMultiplier = 1
            u.critChance = -1
            u.onAttackLand("normal", v)
            const number = s.children.list.find((o) => o.front && o.visible && !shown.has(o) && o.alpha > 0 && Math.abs(o.x - v.x) <= 2 && o.y < v.y)
            const fx = particles().filter(
                ({ p, x, y }) => !old.has(p) && p.alpha > 0 && p.scaleX > 0 && p.scaleY > 0 && Math.hypot(x - v.x, y - v.y) < 2,
            )
            return {
                time,
                at: s.combatClock.nowMs,
                ad: u.attackDamage,
                hp,
                after: v.health,
                loss: hp - v.health,
                x: v.x,
                y: v.y,
                fx: fx.length,
                text: number && [number.front, number.back].map((l) => (l.visible && l.alpha > 0 ? l.text : "")),
            }
        })
        t.diagnostic(JSON.stringify(result))
        assert.equal(result.at, result.time)
        assert.ok(result.loss > 0 && result.fx > 0)
        assert.deepEqual(result.text, Array(2).fill(String(Math.round(result.loss))))
        return result.loss
    }
    const {zone}=require('./inventoryCanvas.cjs')
    const bag = zone(p,'bag:0'), gear = zone(p,'gear:0')
    const before = await hit()
    await bag.dragTo(gear)
    await wait(p, () => ec.companions["npc:1"].equipped.length === 1)
    assert.ok((await hit()) > before)
    await gear.dragTo(bag)
    await wait(p, () => !ec.companions["npc:1"].equipped.length)
    assert.equal(await hit(), before)
    await bag.dragTo(gear)
    await wait(p, () => ec.companions["npc:1"].equipped.length === 1)
    await p.keyboard.press("Escape")
    await wait(p, () => !ec.panel)
    await p.evaluate(() => {
        const w = s.economy.authority.players.get("local")
        w.inventory = Array.from({ length: 20 }, (_, i) => ({ id: `i${400 + i}`, key: "rod" }))
        s.formation.configure("gate")
    })
    await wait(p, () => s.formation.nearby(h))
    await p.evaluate(() => s.economy.submit({ op: "use", id: s.formation.recruitment.key }))
    await zone(p, 'replace:npc:1').click()
    assert.match(await zone(p, 'confirm').innerText(), /Confirmar troca.*Chão: 1/i)
    await zone(p, 'confirm').click()
    await wait(p, () => !s.formation.npc.has(1) && ec.market.ground.some((d) => d.item?.id === "i301"))
    await shot(p, "devolucao")
    const excess = Array.from({ length: 256 }, (_, index) => ({ id: `i${500 + index}`, key: "belt" }))
    const verify = async () => {
        await p.waitForFunction(() => window.s?.floor === 2 && !s.loading && window.ec?.market, null, { timeout: 90000 })
        const copies = await p.evaluate(() => {
            const a = s.economy.authority
            return {
                ground: a.market.ground.filter(d => d.item).map(d => d.item),
                pending: a.pendingReturns(),
                held: [...ec.wallet.inventory, ...ec.wallet.equipped, ...Object.values(ec.companions).flatMap(n => n.equipped)].map(i => i.id),
                reserved: a.reserved.has("i301"),
            }
        })
        assert.deepEqual(copies.pending, [{ id: "i301", key: "sword" }, ...excess])
        assert.ok(copies.ground.length > 0 && copies.ground.length < copies.pending.length)
        assert.deepEqual(copies.ground, copies.pending.slice(0, copies.ground.length))
        assert.ok(copies.reserved && !copies.held.includes("i301"))
    }
    await p.evaluate(items => {
        for (const item of items) s.economy.authority.dropCopy(item, h)
        s.economy.authority.put({kind: "item", item: {id: "i302", key: "belt"}}, h)
        s.expedition.descend(2)
    }, excess)
    await verify()
    await p.reload({ waitUntil: "domcontentloaded" })
    await p.evaluate(async () => {
        const { EventBus } = await import("/src/game/tools/EventBus.ts")
        EventBus.on("game-ready", scene => window.s = scene)
        EventBus.on("adventure-economy", data => window.ec = data)
    })
    for (const name of ["Jogar", "Aventura", /Continuar sozinho/i]) await p.getByRole("button", { name, exact: true }).click()
    await verify()
    const count = await p.evaluate(() => {
        const a = s.economy.authority
        a.players.get("local").inventory.pop()
        s.economy.submit({op: "use", id: a.market.ground[0].id})
        return a.market.ground.length
    })
    await wait(p, () => ec.wallet.inventory.some(i => i.id === "i301"))
    assert.deepEqual(await p.evaluate(() => s.economy.authority.pendingReturns()), excess)
    assert.deepEqual(await p.evaluate(() => ec.market.ground.map(d => d.item)), excess.slice(0, count))
})
