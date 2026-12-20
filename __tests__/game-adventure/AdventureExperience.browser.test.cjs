const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, click, shot } = require("./economyBrowser.cjs")
const { pilot } = require("./expeditionExperience.cjs")
process.env.DUNGEON_SIZE ??= "Pequena"
process.env.DUNGEON_SEED ??= "3"
for (const branch of [0, 1])
    test(`ramo ${branch}`, async (t) => {
        const [p] = await party(t, `rota-${branch}`, false, process.env.HERO || "Laherce")
        await p.evaluate(pilot, branch)
        try {
            await p.waitForFunction(() => journey.gate || journey.result, null, { timeout: 300000 })
            assert.ok(await p.evaluate(() => !!journey.gate))
            await p.keyboard.press("c")
            await shot(p, `ficha-${branch}`)
            await p.keyboard.press("c")
            await p.keyboard.press("e")
            await click(p, "Enfrentar")
            await p.waitForFunction(() => !!s.expedition.boss.strike)
            await shot(p, `rei-${branch}`)
            await p.waitForFunction(() => journey.result, null, { timeout: 360000 })
            const j = await p.evaluate(() => journey)
            assert.ok(j.entry)
            if (j.result.phase === "won") assert.ok(j.result.total > j.entry.total)
            if (process.env.ADVENTURE_SHOTS)
                require("node:fs").writeFileSync(`${process.env.ADVENTURE_SHOTS}/rota-${branch}.json`, JSON.stringify(j, null, 2))
        } finally {
            t.diagnostic(JSON.stringify(await p.evaluate(() => journey)))
        }
    })
