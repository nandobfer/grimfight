const {zone,message}=require('./inventoryCanvas.cjs')
const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, wait, shot, go } = require("./economyBrowser.cjs")
const { aim } = require("./economyRoute.cjs")
process.env.DUNGEON_SEED = "152"
test("equipamento real, descida e retomada pelo menu", async (t) => {
    const [p] = await party(t, "checkpoint-potion")
    await p.evaluate(() => {
        s.formation.configure("+grok")
        s.formation.configure("+grok")
        const wallet = s.economy.authority.players.get("local")
        wallet.inventory.push({ id: "p1", key: "healthpotion" }, { id: "i1", key: "belt" }, { id: "i2", key: "sword" })
        const u = s.formation.npc.get(1).unit
        u.health = u.maxHealth / 2
        s.economy.changed()
    })
    const inspect = () =>
        p.evaluate(() =>
            [...s.formation.npc.values()].map(({ unit: u }) => ({
                id: u.id,
                hp: u.health,
                max: u.maxHealth,
                ad: u.attackDamage,
                items: [...u.items].map((i) => i.id),
            })),
        )
    const before = await inspect()
    await p.keyboard.press("i")
    const gear = zone(p,'gear:0'), item = zone(p,'bag:1')
    await zone(p,'ally:npc:1').click()
    await item.dragTo(gear)
    await wait(p, () => ec.companions["npc:1"].equipped.length === 1)
    const equipped = await inspect()
    assert.ok(equipped[0].max > before[0].max)
    assert.equal(equipped[0].hp / equipped[0].max, 0.5)
    assert.deepEqual(equipped[1], before[1])
    await gear.dragTo(zone(p,'bag:4'))
    await wait(p, () => !ec.companions["npc:1"].equipped.length)
    assert.deepEqual(await inspect(), before)
    await item.dragTo(gear)
    await wait(p, () => ec.companions["npc:1"].stats.attackDamage > ec.companions["npc:2"].stats.attackDamage)
    await zone(p,'ally:npc:2').click()
    await item.dragTo(gear)
    await wait(p, () => ec.companions["npc:2"].equipped.length === 1)
    const saved = await inspect()
    await shot(p, "gemeos")
    await p.keyboard.press("Escape")
    await wait(p, () => !ec.panel)
    await p.evaluate(() => s.expedition.descend(s.floor + 1))
    const check = async () => {
        await wait(p, () => window.s?.floor === 2 && !s.loading && window.ec?.companions["npc:2"]?.equipped.length === 1)
        const restored = await inspect()
        assert.deepEqual(
            restored.map((u) => u.items),
            saved.map((u) => u.items),
        )
        assert.ok(restored.every((u) => u.hp === u.max))
        assert.deepEqual(await p.evaluate(() => ec.wallet.inventory), [{ id: "p1", key: "healthpotion" }])
        t.diagnostic(JSON.stringify({ before, saved, restored }))
    }
    await check()
    await p.reload({ waitUntil: "domcontentloaded" })
    await p.evaluate(async () => {
        const { EventBus } = await import("/src/game/tools/EventBus.ts")
        EventBus.on("game-ready", (scene) => (window.s = scene))
        EventBus.on("adventure-economy", (data) => (window.ec = data))
    })
    for (const name of ["Jogar", "Aventura", /Continuar sozinho/i]) await p.getByRole("button", { name, exact: true }).click()
    await check()
    await p.keyboard.press("i")
    await zone(p,'ally:npc:1').click()
    await shot(p, "retomada")
})
process.env.PARTY_PREVIEW = "1"
test("saque natural, compra, autocura e companheiros iguais", async (t) => {
    const [p] = await party(t, "potion")
    await p.evaluate(() => {
        for (const e of s.enemyTeam.getChildren()) e.frozen = true
    })
    const potions=await p.evaluate(()=>[...s.economy.authority.chests].filter(([key,type])=>s.economy.authority.loot.roll(type,key).potion).map(([key])=>key))
    assert.equal(potions.length,2)
    for (const [index, key] of potions.entries()) {
        await go(p, key)
        await aim(p, key)
        await p.keyboard.press("e")
        await wait(p, () => ec.market.ground.some((d) => d.item?.key === "healthpotion"))
        const id = await p.evaluate(() => ec.market.ground.find((d) => d.item?.key === "healthpotion").id)
        // A pilha pode estar junto à parede. Use o ponto livre validado pelo jogo.
        await p.evaluate(id => {
            const drop = s.economy.world.objects.get(id)
            h.teleportTo(drop.x, drop.y)
            s.view = undefined
        }, id)
        await wait(p, id => s.view && s.economy.world.nearby(h, id), id)
        await aim(p, id)
        await shot(p, "saque" + index)
        if (index) await p.keyboard.press("e")
        else await p.mouse.down().then(() => p.mouse.up())
        await wait(p, (n) => ec.wallet.inventory.length === n, index + 1)
        await wait(p, () => !document.body.innerText.includes('Falha ao salvar'))
    }
    await go(p, "shop")
    await p.evaluate(() => {
        s.economy.authority.players.get("local").gold = 100
        s.economy.changed()
    })
    await aim(p, "shop")
    await p.keyboard.press("e")
    const offer = zone(p,'potion')
    await offer.click()
    await shot(p, "comerciante")
    await zone(p,'Comprar').click()
    await offer.dragTo(zone(p,'bag:4'))
    await wait(p, () => ec.wallet.inventory.length === 4 && ec.market.offers.at(-1).remaining === 1)
    await p.keyboard.press("Escape")
    await wait(p, () => !ec.panel)
    await p.evaluate(() => {
        s.formation.configure("+grok")
        s.formation.configure("+grok")
        h.health = h.maxHealth / 2
        const u = s.formation.npc.get(2).unit
        u.health = u.maxHealth / 2
    })
    await p.keyboard.press("i")
    await zone(p,'ally:npc:2').click()
    const first = zone(p,'bag:0')
    await first.click()
    await zone(p,'Usar em você').click()
    await wait(p, () => ec.wallet.inventory.length === 3 && h.health > h.maxHealth / 2)
    await first.dragTo(p.locator('.party-body [data-ally="npc:1"]'))
    assert.equal(await p.evaluate(() => ec.wallet.inventory.length), 3)
    await first.dragTo(p.locator('.party-body [data-ally="npc:2"]'))
    await wait(p, () => ec.wallet.inventory.length === 2 && s.formation.npc.get(2).unit.health > s.formation.npc.get(2).unit.maxHealth / 2)
    await shot(p, "mochila")
})

test("mouse: cura atrás da mochila e cancelamento sobre inimigo adjacente", async (t) => {
    const [p] = await party(t, "overlap")
    await p.setViewportSize({ width: 1280, height: 720 })
    await p.evaluate(() => {
        s.formation.configure("+grok")
        s.economy.authority.players.get("local").inventory.push({ id: "p1", key: "healthpotion" }, { id: "i1", key: "rod" })
        s.economy.changed()
    })
    await p.keyboard.press("i")
    const slot = index => zone(p,`bag:${index}`)
    await p.evaluate(() => s.scene.pause())
    const overlap = async index => p.evaluate(box => {
        const r = s.game.canvas.getBoundingClientRect(), v = s.cameras.main.worldView
        const x = box.x + box.width / 2, y = box.y + box.height / 2
        const u = s.formation.npc.get(1).unit
        u.health = u.maxHealth / 3
        u.setVisible(true).setPosition(v.x + (x - r.left) * v.width / r.width, v.y + (y - r.top) * v.height / r.height)
        const enemy = s.enemyTeam.getChildren().find(e => e.active)
        enemy.setVisible(true).setAlpha(1).setPosition(u.x + 12 * v.width / r.width, u.y)
        return { x, y, hp: u.health, bag: ec.wallet.inventory }
    },await slot(index).boundingBox())
    const occupied = await overlap(1)
    assert.equal(await p.evaluate(({ x, y }) => ec.targetAt(x, y)?.valid, occupied), true)
    await slot(0).dragTo(slot(1))
    assert.deepEqual(await p.evaluate(() => ec.wallet.inventory), occupied.bag.reverse())
    assert.equal(await p.evaluate(() => s.formation.npc.get(1).unit.health), occupied.hp)
    const point = await overlap(12)
    const drag = async x => {
        const box = await slot(1).boundingBox()
        await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
        await p.mouse.down()
        await p.mouse.move(x, point.y, { steps: 5 })
        await wait(p,()=>s.inventoryHud.dragging)
    }
    await drag(point.x + 12)
    await p.mouse.up()
    assert.deepEqual(await p.evaluate(() => ec.wallet.inventory), point.bag)
    assert.equal(await p.evaluate(() => s.formation.npc.get(1).unit.health), point.hp)
    await drag(point.x)
    await message(p,'Curar Grok #1')
    await p.mouse.up()
    await wait(p, hp => ec.wallet.inventory.length === 1 && s.formation.npc.get(1).unit.health > hp, point.hp)
    await p.evaluate(() => s.scene.resume())
})

test("toque: retrato e personagem no mapa", async (t) => {
    const [p] = await party(t, "touch-potion")
    await p.evaluate(() => {
        s.formation.configure("+grok")
        const w = s.economy.authority.players.get("local")
        w.inventory.push({ id: "p901", key: "healthpotion" }, { id: "p902", key: "healthpotion" })
        s.economy.changed()
    })
    const cdp = await p.context().newCDPSession(p)
    const touch = (type, point) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: point ? [point] : [] })
    const center = async (loc) => {
        const r = await loc.boundingBox()
        return { x: r.x + r.width / 2, y: r.y + r.height / 2 }
    }
    for (const [width, height] of [
        [390, 844],
        [844, 390],
    ]) {
        await p.setViewportSize({ width, height })
        await p.keyboard.press("i")
        const slot = zone(p,'bag:0')
        await slot.scrollIntoViewIfNeeded()
        const before = await p.evaluate(() => {
            const u = s.formation.npc.get(1).unit
            u.health = u.maxHealth / 2
            return { hp: u.health, n: ec.wallet.inventory.length }
        })
        await touch("touchStart", await center(slot))
        await touch("touchMove", { x: width - 15, y: 15 })
        await wait(p,()=>s.inventoryHud.dragging)
        const target =
            width < height
                ? await center(p.locator('.party-body [data-ally="npc:1"]'))
                : await p.evaluate(() => {
                      const r = s.game.canvas.getBoundingClientRect(),
                          u = s.formation.npc.get(1).unit,
                          v = s.view
                      return { x: r.left + ((u.x - v.x) * r.width) / v.width, y: r.top + ((u.y - v.y) * r.height) / v.height }
                  })
        await touch("touchMove", target)
        await message(p,'Curar Grok #1')
        await shot(p, `toque-${width}`)
        await touch("touchEnd")
        await wait(p, ({ hp, n }) => s.formation.npc.get(1).unit.health > hp && ec.wallet.inventory.length === n - 1, before)
        await p.keyboard.press("Escape")
        await wait(p, () => !ec.panel)
    }
})
