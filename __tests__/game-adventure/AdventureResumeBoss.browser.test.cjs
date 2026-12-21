const test = require("node:test")
const assert = require("node:assert/strict")
const { party, wait, shot, click } = require("./economyBrowser.cjs")
process.env.EXPEDITION_PREVIEW = "1"
process.env.DUNGEON_SIZE = "Pequena"
process.env.DUNGEON_SEED = "4"
test("sem tesouro: continuar durante aviso, vitória e próximo andar", async (t) => {
    const [p] = await party(t, "rei", false, "Maximus")
    const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem("grimfight:adventure:expedition:preview:expedition")))
    const resume = async () => {
        await p.reload()
        await p.evaluate(async () => {
            const { EventBus } = await import("/src/game/tools/EventBus.ts")
            EventBus.on("game-ready", (scene) => {
                window.s = scene
                window.h = scene.hero
                // The first frame after the restore, before the resumed strike can land.
                window.resumed = undefined
                const first = () => {
                    const e = scene.expedition
                    if (!e) return
                    scene.events.off("postupdate", first)
                    const strike = e.boss.strike
                    window.resumed = {
                        monster: e.ruler.name,
                        plan: structuredClone(e.plan),
                        names: e.boss.pattern.map((a) => a.name),
                        strike: strike && { kind: strike.kind, name: strike.name, shape: strike.shape, points: strike.points.length },
                    }
                }
                scene.events.on("postupdate", first)
            })
            EventBus.on("adventure-economy", (data) => (window.ec = data))
        })
        for (const name of ["Jogar", "Aventura", /Continuar sozinho/i]) await click(p, name)
        await wait(p, () => window.s && s.expedition && window.ec)
    }
    assert.equal((await saved()).floor.treasure, undefined)
    await p.evaluate(() => {
        const { x, y } = s.economy.layout.chests[0]
        h.teleportTo(x, y + 48)
    })
    await shot(p, "comum")
    await p.keyboard.press("e")
    await wait(p, () => ec.market.opened.length)
    await p.evaluate(() => {
        const { x, y } = ec.market.ground[0]
        h.teleportTo(x, y)
    })
    await p.keyboard.press("e")
    await wait(p, () => ec.wallet.gold > 0)
    await p.evaluate(() => {
        const { x, y } = s.economy.layout.shop
        h.teleportTo(x, y + 64)
    })
    await p.keyboard.press("e")
    await wait(p, () => ec.panel === "shop")
    await shot(p, "loja-sem-tesouro")
    await p.keyboard.press("Escape")
    await wait(p, () => !ec.panel)
    await click(p, /Grupo completo/i)
    await click(p, /Antessala/i)
    await wait(p, () => s.geometry.interaction.near?.bounds.gate)
    await p.keyboard.press("e")
    await click(p, /^Enfrentar$/i)
    await p.evaluate(
        () =>
            new Promise((resolve) => {
                const tick = () => {
                    const k = s.expedition.ruler
                    if (!s.expedition.boss.strike) return
                    k.health = Math.floor(k.maxHealth * 0.43)
                    s.events.off("postupdate", tick)
                    s.toggle()
                    resolve()
                }
                s.events.on("postupdate", tick)
            }),
    )
    const before = await saved()
    assert.equal(before.floor.expedition.phase, "battle")
    assert.ok(before.floor.expedition.boss.strike.remaining > 0)
    const prepared = await p.evaluate(() => ({ names: s.expedition.boss.pattern.map((a) => a.name), title: s.expedition.plan.title }))
    await resume()
    await wait(p, () => window.resumed)
    const back = await p.evaluate(() => window.resumed)
    // Species, title and the ordered rotation survive the reload, and so does the strike in preparation.
    assert.deepEqual(back.plan, before.boss)
    assert.equal(back.monster, before.boss.monster)
    assert.equal(back.plan.title, prepared.title)
    assert.deepEqual(back.names, prepared.names)
    const held = before.floor.expedition.boss.strike
    assert.ok(back.strike, "o golpe em preparação precisa voltar com a luta")
    assert.equal(back.strike.kind, held.kind)
    assert.equal(back.strike.name, held.name)
    assert.equal(back.strike.shape, held.shape)
    assert.equal(back.strike.name, prepared.names[held.kind])
    assert.equal(back.strike.points, held.points.length)
    const after = await saved()
    assert.equal(after.floor.expedition.phase, "battle")
    assert.equal(after.members.length, before.members.length)
    assert.deepEqual(after.floor.actors.find(a=>a.id==='king').bases,before.floor.actors.find(a=>a.id==='king').bases)
    assert.deepEqual(after.floor.expedition.bossGroup,before.floor.expedition.bossGroup)
    assert.ok(after.floor.actors.find((a) => a.id === "king").health <= before.floor.actors.find((a) => a.id === "king").health)
    await shot(p, "rei-retomado")
    await p.evaluate(() => {
        const k = s.expedition.king
        k.health = 0
        k.die()
    })
    await wait(p, () => s.expedition.phase === "won" && s.expedition.gate.open)
    await p.keyboard.press("Escape")
    const won = await saved()
    assert.equal(won.floor.expedition.phase, "won")
    await resume()
    await wait(p, () => s.expedition.phase === "won")
    assert.deepEqual((await saved()).seats, won.seats)
    assert.deepEqual((await saved()).floor.economy, won.floor.economy)
    await shot(p, "vitoria-retomada")
    await p.evaluate(() => {
        const c = s.expedition.center
        h.teleportTo(c.x, c.y - 180)
    })
    await wait(p, () => s.geometry.interaction.near?.id === -500)
    await p.keyboard.press("e")
    await click(p, /^Descer$/i)
    await wait(p, () => s.floor === 2 && s.combatClock.nowMs > 0)
    await resume()
    assert.equal((await saved()).config.floor, 2)
    assert.equal((await saved()).floor.expedition.phase, "explore")
    await shot(p, "descida-retomada")
})
