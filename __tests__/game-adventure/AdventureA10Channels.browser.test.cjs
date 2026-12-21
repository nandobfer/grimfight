const test = require("node:test")
const assert = require("node:assert/strict")
const { party } = require("./economyBrowser.cjs")
process.env.A10_PREVIEW = process.env.LOCAL_SIGNAL = process.env.CHROMIUM_GUEST = "1"

test("A10: corrente de Rodolfo e canal do clone nas duas telas", async (t) => {
    const pages = await party(t, "a10-canais", true, "Antonio")
    const [host, guest] = pages
    await host.evaluate(async () => {
        const { EventBus } = await import("/src/game/tools/EventBus.ts")
        window.run = (action) => EventBus.emit("party-preview", action)
        run("+rodolfo")
        run("+chichi")
        const npc = (name) => [...s.formation.npc.values()].find((n) => n.unit.name === name).unit
        window.mage = npc("rodolfo")
        window.master = npc("chichi")
        for (let i = 0; i < 2; i++) s.formation.changeStance(s.economy.local, master.id)
        if (master.stance !== "back") throw Error("Postura de cura indisponível")
    })
    await guest.waitForFunction(() => s.formation.npc.size === 2)
    await Promise.all(
        pages.map((p) =>
            p.evaluate(async () => {
                const { RenewingMistChannel } = await import("/src/game/fx/RenewingMistChannel.ts")
                window.proof = { damage: 0, bolts: 0 }
                const strokes = new Set()
                const observe = () => {
                    for (const g of s.perRoundFx.getChildren()) {
                        if (!g.visible || !g.active || !g.commandBuffer?.length) continue
                        if (g.commandBuffer.includes(0x6624ed)) strokes.add(g)
                        if (g instanceof RenewingMistChannel && g.source.visible && g.receiver.visible && !window.channel) {
                            window.channel = g
                            proof.target = s.replication.actors.indexOf(g.target)
                            proof.clone = g.caster.id ?? [...s.replication.special.minions].find(([, v]) => v.sprite === g.caster)?.[0]
                        }
                    }
                    proof.bolts = strokes.size
                    proof.ended = !!window.channel && !channel.active && !channel.source.active && !channel.receiver.active
                }
                s.events.on("postupdate", observe)
                window.finish = () => s.events.off("postupdate", observe)
            }),
        ),
    )
    await host.evaluate(() => {
        const enemy = s.enemyTeam.getChildren().find((u) => u.active)
        enemy.health = enemy.maxHealth = 50000
        run("destiny:95")
        run("fight")
        master.teleportTo(enemy.x + 20, enemy.y)
        master.health = master.maxHealth / 3
        master.on("cast", () => (proof.summoned = true))
        s.events.on("adventure-result", (caster, o) => {
            if (caster !== mage || o.kind !== "fate" || proof.roll) return
            const primary = mage.target,
                hp = primary.health
            proof.roll = o.roll
            queueMicrotask(() => {
                proof.damage = hp - primary.health
                proof.finished = !mage.casting
            })
        })
        run("resource")
    })
    try {
        await Promise.all(pages.map((p) => p.waitForFunction(() => proof.bolts && proof.clone && proof.ended)))
    } finally {
        const [a, b] = await Promise.all(
            pages.map((p) =>
                p.evaluate(() => {
                    finish()
                    return proof
                }),
            ),
        )
        t.diagnostic(JSON.stringify({ host: a, guest: b }))
        assert.ok(a.damage > 0 && a.finished && a.roll === 95)
        assert.ok(a.bolts > 0 && b.bolts > 0)
        assert.ok(a.target >= 0 && a.clone && a.ended && b.ended)
        assert.deepEqual([b.target, b.clone], [a.target, a.clone])
    }
})
