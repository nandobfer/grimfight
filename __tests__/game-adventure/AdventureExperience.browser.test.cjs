const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, click, shot } = require("./economyBrowser.cjs")
const { pilot } = require("./expeditionExperience.cjs")
process.env.DUNGEON_SIZE ??= "Pequena"
process.env.DUNGEON_SEED ??= "3"
const duo = !!process.env.DUO
if (process.env.FULL) process.env.EXPEDITION_PREVIEW = "1"
const controlled = process.env.DUNGEON_SIZE === "Pequena" && process.env.DUNGEON_SEED === "3" && !process.env.HERO
test("entrada e vitória nas duas rotas", async (t) => {
    const runs = []
    for (const branch of [0, 1])
        await t.test(`ramo ${branch}`, async (t) => {
            const [p, q] = await party(t, `rota-${branch}`, duo, process.env.HERO || "Laherce")
            if (process.env.FULL) await click(p, /Grupo completo/i)
            if (q) await q.evaluate(pilot, branch)
            await p.evaluate(pilot, branch)
            try {
                await p.waitForFunction(() => journey.gate || journey.result, null, { timeout: 180000 })
                assert.ok(await p.evaluate(() => !!journey.gate))
                await p.keyboard.press("c")
                await shot(p, `ficha-${branch}`)
                await p.keyboard.press("c")
                if (process.env.RECRUIT) {
                    await p.evaluate(() => {
                        window.aimRecruit = true
                        const { x, y, width, height } = s.formation.recruit.bounds,
                            v = s.view,
                            canvas = s.game.canvas,
                            r = canvas.getBoundingClientRect()
                        canvas.dispatchEvent(
                            new PointerEvent("pointermove", {
                                pointerType: "mouse",
                                clientX: r.left + ((x + width / 2 - v.x) * r.width) / v.width,
                                clientY: r.top + ((y + height / 2 - v.y) * r.height) / v.height,
                            }),
                        )
                    })
                    await p.waitForFunction(() => s.geometry.interaction.near === s.formation.recruit)
                    await p.keyboard.press("e")
                    await click(p, "Recrutar")
                    await p.waitForFunction(() => s.formation.npc.size === 1 && s.geometry.interaction.near?.bounds.gate)
                }
                await p.keyboard.press("e")
                if (q) await Promise.all([p, q].map((page) => click(page, "Estou pronto")))
                else await click(p, "Enfrentar")
                await p.waitForFunction(() => !!s.expedition.boss.strike, null, { timeout: 60000 })
                await shot(p, `rei-${branch}`)
                await p.waitForFunction(() => journey.result, null, { timeout: 360000 })
                const j = await p.evaluate(() => journey)
                if (q) {
                    const { phase, level, xp, total } = j.result
                    await q.waitForFunction(
                        ({ phase, total }) => s.expedition.flow.phase === phase && ec.formation?.total === total,
                        { phase, total },
                    )
                    j.guest = await q.evaluate(() => {
                        const { level, xp, total } = ec.formation
                        return { entry: journey.entry, result: { level, xp, total } }
                    })
                    assert.deepEqual(j.guest.result, { level, xp, total })
                }
                runs.push(j)
                if (process.env.XP_RESULTS)
                    require("node:fs").writeFileSync(`${process.env.XP_RESULTS}-${branch}.json`, JSON.stringify(j, null, 2))
                assert.ok(j.entry)
                if (controlled) assert.equal(j.result.phase, "won")
                if (j.result.phase === "won") assert.ok(j.result.total > j.entry.total)
                if (process.env.ADVENTURE_SHOTS)
                    require("node:fs").writeFileSync(`${process.env.ADVENTURE_SHOTS}/rota-${branch}.json`, JSON.stringify(j, null, 2))
            } finally {
                t.diagnostic(JSON.stringify(await p.evaluate(() => journey)))
            }
        })
    if (controlled) {
        assert.equal(runs.length, 2)
        const [short, long] = runs
        assert.equal(short.entry.level, 1)
        assert.ok(long.first.ms < long.entry.ms && long.entry.level > short.entry.level)
        assert.equal(short.entry.boss, long.entry.boss)
        const conditions = (j) => j.entry.party.map((u) => [u.name, u.gear, u.hp / u.max])
        assert.deepEqual(conditions(short), conditions(long))
        for (const j of runs) if (duo) assert.equal(j.guest.entry.total, j.entry.total)
    }
})
