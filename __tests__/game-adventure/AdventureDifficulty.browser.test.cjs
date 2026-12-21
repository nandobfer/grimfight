const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, wait } = require("./economyBrowser.cjs")

async function parity(pages) {
    const states = await Promise.all(
        pages.map((p) =>
            p.evaluate(() => ({
                bases: s.enemyTeam.getChildren().map((u) => [u.name, u.baseMaxHealth, u.baseAttackDamage, u.baseAbilityPower, u.maxHealth]),
                groups: s.expedition.groups(),
            })),
        ),
    )
    for (const state of states) assert.deepEqual(state, states[0])
    return states[0]
}

async function vote(pages, stairs) {
    await pages[0].evaluate((stairs) => s.expedition.use(s.party[0], stairs ? { id: -500 } : s.expedition.gate), stairs)
    await Promise.all(
        pages.map(async (p) => {
            await wait(p, () => !!s.expedition.view?.ready)
            await p.evaluate(() => s.expedition.action("ready"))
        }),
    )
}

async function revivePairs(pages) {
    const [host, guest] = pages
    await host.evaluate(() => {
        const [a, b, c, d] = s.party.map((p) => p.unit)
        c.teleportTo(a.x, a.y - 50)
        d.teleportTo(b.x, b.y + 50)
        for (const u of [c, d]) {
            u.health = 0
            u.die()
        }
    })
    await wait(guest, () => !s.party[3].unit.active && !s.party[2].unit.active)
    await host.keyboard.press("e")
    await wait(guest, () => s.expedition.view?.progress !== undefined)
    await wait(guest, () => s.geometry.interaction.near?.id === -513)
    await guest.keyboard.press("e")
    await wait(host, () => s.expedition.channels.size === 2)
    await Promise.all(pages.map((p) => wait(p, () => s.party.every((p) => p.unit.active))))
}

async function gold(pages) {
    const [host, , , fourth] = pages
    const id = await host.evaluate(() => {
        const a = s.economy.authority
        a.put({ kind: "gold", amount: 2, source: "common" }, s.party[3].unit)
        s.economy.changed()
        return a.market.ground.at(-1).id
    })
    await wait(fourth, (id) => s.economy.world.nearby(h, id), id)
    await fourth.keyboard.press("e")
    await Promise.all(pages.map((p) => wait(p, (id) => !ec.market.ground.some((d) => d.id === id), id)))
    assert.equal(await host.evaluate(() => s.economy.authority.goldRemainder), 2)
    for (const p of pages) assert.equal(await p.evaluate(() => ec.wallet.gold), 0)
}

for (const n of [4, 1, 2, 3])
    test(`entrada e escala com ${n} humanos`, async (t) => {
        process.env.DUNGEON_SIZE = "Grande"
        process.env.DUNGEON_SEED = "14"
        const pages = await party(t, `difficulty-${n}`, n === 1 ? false : n)
        const [host] = pages
        const positions = await Promise.all(pages.map((p) => p.evaluate(() => [h.x, h.y, ec.wallet.playerId])))
        assert.equal(new Set(positions.map(([x, y]) => `${x}:${y}`)).size, n)
        assert.equal(new Set(positions.map((row) => row[2])).size, n)
        const initial = await parity(pages)
        assert.equal(initial.groups.floorGroup.humans.length, n)
        t.diagnostic(JSON.stringify({ positions, monster: initial.bases[0] }))
        if (n === 4) {
            await pages[3].mouse.move(860, 390)
            await pages[3].keyboard.down("d")
            await wait(host, (x) => s.party[3].unit.x > x + 20, positions[3][0])
            await pages[3].keyboard.up("d")
            await gold(pages)
            await revivePairs(pages)
        }
        if (n === 1 || n === 4) {
            await host.evaluate(() => s.formation.prepareGroup())
            await Promise.all(pages.map((p) => wait(p, (n) => s.formation.npc.size === 6 - n, n)))
            assert.deepEqual(await parity(pages), initial)
        }
        if (n === 4)
            t.diagnostic(
                JSON.stringify(
                    await host.evaluate(async () => {
                        const bytes = async () =>
                            (
                                await Promise.all(
                                    [...s.session.net.links.values()].map(async ({ pc }) =>
                                        [...(await pc.getStats()).values()]
                                            .filter((x) => x.type === "data-channel")
                                            .reduce((sum, x) => sum + x.bytesSent, 0),
                                    ),
                                )
                            ).reduce((a, b) => a + b, 0)
                        const before = await bytes(),
                            start = performance.now(),
                            times = []
                        let prev = start
                        const step = () => {
                            const now = performance.now()
                            times.push(now - prev)
                            prev = now
                        }
                        s.game.events.on("poststep", step)
                        try {
                            await new Promise((resolve) => setTimeout(resolve, 3500))
                        } finally {
                            s.game.events.off("poststep", step)
                        }
                        const duration = (performance.now() - start) / 1000,
                            now = performance.now()
                        s.flushSave()
                        const saveMs = performance.now() - now
                        return {
                            fps: times.length / duration,
                            p95: times.sort((a, b) => a - b)[Math.floor(times.length * 0.95)],
                            saveMs,
                            bytesPerSecond: ((await bytes()) - before) / duration,
                            heap: performance.memory?.usedJSHeapSize,
                            savedBytes: new Blob([JSON.stringify(s.roster.saved)]).size,
                        }
                    }),
                ),
            )
        if (n === 2)
            await pages[1].evaluate(() => {
                const receive = s.session.onPacket
                s.session.onPacket = (id, msg, fast) => {
                    if (msg.kind !== "boss-bases") return receive(id, msg, fast)
                    s.session.onPacket = receive
                    window.deliverBases = () => receive(id, msg, fast)
                }
            })
        await vote(pages, false)
        await Promise.all(pages.map((p) => wait(p, () => s.expedition.phase === "battle")))
        if (n === 2) {
            const guest = pages[1]
            await wait(guest, () => !!window.deliverBases)
            const wounded = await host.evaluate(() => {
                const boss = s.expedition.ruler
                boss.health = Math.floor(boss.maxHealth / 2)
                return boss.health
            })
            await wait(guest, (hp) => s.expedition.ruler.health > 0 && s.expedition.ruler.health <= hp, wounded)
            const result = await guest.evaluate(() => {
                const boss = s.expedition.ruler
                const state = () => [boss.health, boss.shield, boss.mana, boss.active, boss.target?.name]
                const before = state(),
                    old = boss.baseMaxHealth
                window.deliverBases()
                return {
                    before,
                    after: state(),
                    old,
                    updated: boss.baseMaxHealth,
                    stats: [boss.maxHealth, boss.attackDamage, boss.abilityPower],
                }
            })
            assert.notEqual(result.old, result.updated)
            assert.deepEqual(result.after, result.before)
            assert.deepEqual(
                result.stats,
                await host.evaluate(() => {
                    const boss = s.expedition.ruler
                    return [boss.maxHealth, boss.attackDamage, boss.abilityPower]
                }),
            )
        }
        const battle = await parity(pages)
        assert.equal(battle.groups.bossGroup.humans.length, n)
        assert.equal(battle.groups.bossGroup.npcs.length, n === 1 || n === 4 ? 6 - n : 0)
        t.diagnostic(JSON.stringify({ boss: battle.bases.at(-1) }))
        await host.evaluate(() => {
            s.expedition.ruler.health = 0
            s.expedition.ruler.die()
        })
        await wait(host, () => s.expedition.phase === "won")
        await vote(pages, true)
        await Promise.all(pages.map((p) => wait(p, () => s.floor === 2 && !s.loading)))
        assert.equal(await host.evaluate(() => s.economy.authority.goldRemainder), n === 4 ? 2 : 0)
        assert.deepEqual((await parity(pages)).groups.floorGroup, battle.groups.bossGroup)
    })
