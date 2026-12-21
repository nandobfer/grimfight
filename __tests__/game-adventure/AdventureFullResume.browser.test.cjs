const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, click, wait, shot } = require("./economyBrowser.cjs")
process.env.DUNGEON_SEED = "12"
process.env.DUNGEON_SIZE = "Pequena"
process.env.EXPEDITION_PREVIEW = "1"
const coop = !!process.env.COOP
const guards = coop && !!process.env.GUARDS
async function fightGuards(t, pages) {
    const [p, q] = pages
    await p.evaluate(() => {
        const a = s.economy.authority,
            reward = a.reward.bind(a)
        window.kills = []
        a.reward = (source, id, access) => {
            const start = a.market.ground.length
            const changed = reward(source, id, access)
            kills.push({ id, drops: structuredClone(a.market.ground.slice(start)) })
            return changed
        }
        s.party.forEach(({ unit }, i) => unit.teleportTo(2150 - 45 * i, 2000))
    })
    await p.mouse.move(1050, 384)
    await q.mouse.move(1050, 384)
    await shot(p, "guardas-porta")
    assert.ok(await p.evaluate(() => !s.geometry.doors[4].open && s.groups.at(-1).agents.every((a) => a.behavior.state === "patrol")))
    await Promise.all(pages.map((page) => page.keyboard.down("d")))
    await wait(p, () => s.geometry.interaction.near === s.geometry.doors[4])
    await p.keyboard.press("e")
    await wait(p, () => s.geometry.doors[4].open && s.groups.at(-1).agents.some((a) => ["combat", "pursuit"].includes(a.behavior.state)))
    await Promise.all(pages.map((page) => page.keyboard.up("d")))
    await p.evaluate(() => s.party.forEach(({ unit }, i) => unit.teleportTo(2390, 1960 + i * 40)))
    await Promise.all(
        pages.map((page) =>
            page.evaluate(() => {
                let side = 1
                const held = new Set()
                const move = (codes) => {
                    for (const code of held)
                        if (!codes.includes(code)) {
                            window.dispatchEvent(new KeyboardEvent("keyup", { code }))
                            held.delete(code)
                        }
                    for (const code of codes)
                        if (!held.has(code)) {
                            window.dispatchEvent(new KeyboardEvent("keydown", { code }))
                            held.add(code)
                        }
                }
                const aim = () => {
                    const distance = (u) => Math.hypot(u.x - h.x, u.y - h.y)
                    const u = s.groups
                        .at(-1)
                        .agents.map((a) => a.actor)
                        .filter((u) => u.active)
                        .sort((a, b) => distance(a) - distance(b))[0]
                    if (!u || !h.active) {
                        move([])
                        return s.events.off("postupdate", aim)
                    }
                    const r = s.game.canvas.getBoundingClientRect(),
                        v = s.view
                    s.game.canvas.dispatchEvent(
                        new PointerEvent("pointermove", {
                            pointerType: "mouse",
                            bubbles: true,
                            clientX: r.left + ((u.x - v.x) * r.width) / v.width,
                            clientY: r.top + ((u.y - v.y) * r.height) / v.height,
                        }),
                    )
                    if (h.y > 2010) side = -1
                    if (h.y < 1950) side = 1
                    const codes = [side > 0 ? "KeyS" : "KeyW"]
                    if (distance(u) < 185 && h.x > 2340) codes.push("KeyA")
                    if (distance(u) > h.calculateAttackRange() * 0.9) codes.push("KeyD")
                    move(codes)
                }
                s.events.on("postupdate", aim)
            }),
        ),
    )
    await wait(p, () => kills.length >= 3 || s.party.some((x) => !x.unit.active))
    const kills = await p.evaluate(() => window.kills)
    t.diagnostic(JSON.stringify(kills))
    assert.deepEqual(kills.map((k) => k.id).sort(), ["11:0", "11:1", "11:2"])
    const ground = kills.flatMap((k) => k.drops)
    const expected = await p.evaluate(() => s.groups.at(-1).agents.map(({spawn},i) => {
        const roll = s.economy.authority.loot.roll(i ? 'common' : 'strong',spawn.id)
        return {id:spawn.id, rewards:[...(roll.gold ? [roll.gold] : []),...roll.keys,...(roll.potion ? ['healthpotion'] : [])]}
    }))
    for (const {id,rewards} of expected) assert.deepEqual(kills.find(k=>k.id===id).drops.map(d=>d.amount??d.item.key),rewards)
    const pile = kills.find((k) => k.id === "11:0").drops.find((d) => d.kind === "gold")
    assert.ok(pile.amount >= pages.length && pile.source === 'strong')
    for (const page of pages) {
        await wait(page, (n) => ec.market.ground.length === n && s.groups.at(-1).agents.every((a) => !a.actor.active), ground.length)
        assert.deepEqual(await page.evaluate(() => ec.market.ground), ground)
        assert.equal(await page.evaluate(() => ec.market.opened.length), 0)
        await shot(page, page === p ? "guardas-saque" : "guardas-j2-saque")
    }
    await p.evaluate((d) => s.party.forEach(({ unit }, i) => unit.teleportTo(d.x + i * 12, d.y)), pile)
    await Promise.all(pages.map((page) => wait(page, (id) => s.economy.world.nearby(h, id), pile.id)))
    const { contest } = require("./economyRoute.cjs")
    await contest(p, q, pile.id, "Outro jogador já coletou este item.")
    const result = { gold: Math.floor(pile.amount / pages.length), ground: ground.filter((d) => d.id !== pile.id) }
    for (const page of pages) {
        await wait(page, (id) => !ec.market.ground.some((d) => d.id === id), pile.id)
        assert.deepEqual(await page.evaluate(() => ({ gold: ec.wallet.gold, ground: ec.market.ground })), result)
    }
    await p.evaluate(() => {
        h.health = 0
        h.die()
    })
    await wait(p, () => !h.active && s.party[1].unit.active)
    return result
}
test("andar materializado sobrevive ao fechamento e retomada", async (t) => {
    const name = guards ? "guardas" : coop ? "dupla" : "solo"
    const pages = await party(t, name, coop, guards ? "Megumin" : "Maximus"),
        [p, q] = pages
    const key = "grimfight:adventure:expedition:preview:expedition"
    const saved = () => p.evaluate((key) => JSON.parse(localStorage.getItem(key)), key)
    assert.ok((await saved())?.floor, await p.evaluate(() => s.expedition.saveError))
    await shot(p, name + "-entrada")
    const expected = guards && (await fightGuards(t, pages))
    if (!guards) {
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
    }
    await p.keyboard.press("Escape")
    await click(p, /Voltar ao menu/i)
    await require("./inventoryCanvas.cjs").zone(p, "Confirmar").click()
    await wait(p, () => document.body.innerText.includes("Jogar"))
    const before = await saved()
    if (process.env.LEGACY_DENSITY && !guards) {
        // Represent a pre-rebalance floor: three ordinary rooms and the extra guard group.
        const removed = before.floor.encounters.splice(3, before.floor.encounters.length - 4)
        const ids = removed.flatMap(g => g.members.map(m => m.id))
        before.floor.actors = before.floor.actors.filter(a => !ids.includes(a.id))
        const first = before.floor.actors.find(a => a.id === before.floor.encounters[0].members[0].id)
        first.bases.baseAttackDamage = 9.75
        first.bases.baseAbilityPower = 32.5
        first.bases.baseMaxHealth = first.health = 97.5 * (coop ? 1.35 : 1)
        delete before.floor.expedition.floorGroup
        delete before.goldRemainder
        await p.evaluate(([key,save])=>localStorage.setItem(key,JSON.stringify(save)),[key,before])
    }
    t.diagnostic(`Bytes: ${Buffer.byteLength(JSON.stringify(before))}`)
    if (guards) assert.equal(before.floor.actors.find((a) => a.id === "megumin").active, false)
    else assert.equal(before.floor.economy.market.offers[0].sold, true)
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
        if (guards) {
            assert.ok(await p.getByRole("button", { name: /Continuar sozinho/i }).isDisabled())
            assert.match(await p.locator("body").innerText(), /herói está caído/)
        }
        await click(p, /Reunir/i)
        if (guards) assert.ok(await p.getByRole("button", { name: /Iniciar aventura/i }).isDisabled())
        await q.getByLabel("Código da sala").fill(await p.getByTestId("room").innerText())
        await click(q, /Entrar com código/i)
        await wait(q, () => document.body.innerText.includes("J2"))
        await click(q, /Laherce/i)
        await click(q, /Estou pronto/i)
        await click(p, /Iniciar aventura/i)
    }
    for (const page of pages) {
        await wait(page, (closed) => window.s && !s.loading && window.ec && (closed || ec.market.opened.length), guards)
        if (guards) {
            assert.deepEqual(await page.evaluate(() => ({ gold: ec.wallet.gold, ground: ec.market.ground })), expected)
            assert.equal(await page.evaluate(() => h.active), page === q)
        }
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
        const restored = await page.evaluate(()=>s.groups.flatMap(g=>g.agents.map(({actor,spawn})=>({
            id:spawn.id,baseMaxHealth:actor.baseMaxHealth,baseAttackDamage:actor.baseAttackDamage,baseAbilityPower:actor.baseAbilityPower,
        }))))
        assert.deepEqual(restored,before.floor.encounters.flatMap(g=>g.members.map(({id})=>({id,...before.floor.actors.find(a=>a.id===id).bases}))))
        await shot(page, page === p ? name + "-retomada" : "convidado-retomada")
    }
    const after = await saved()
    assert.equal(after.floor.actors.find((a) => a.id === "11:1").health, before.floor.actors.find((a) => a.id === "11:1").health)
    assert.deepEqual(after.seats, before.seats)
    assert.ok(after.floor.memory.length >= before.floor.memory.length)
})
