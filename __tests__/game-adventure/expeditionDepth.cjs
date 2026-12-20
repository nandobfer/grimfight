const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const { party, click } = require("./economyBrowser.cjs")
process.env.EXPEDITION_PREVIEW = "1"

test("acesso ao portão lateral após troca de andar", async (t) => {
    process.env.DUNGEON_SEED = "182"
    const [p] = await party(t, "gate")
    delete process.env.DUNGEON_SEED
    await click(p, /Grupo completo/i)
    p.once("dialog", (d) => d.accept("2"))
    await click(p, /Andar…/i)
    await p.waitForFunction(() => s.floor === 2 && s.combatClock.nowMs > 500)
    await click(p, /Antessala/i)
    t.diagnostic(JSON.stringify(await p.evaluate(() => [h.x, h.y, s.expedition.gate.bounds, s.formation.recruit.bounds])))
    await p.waitForFunction(() => s.geometry.interaction.near?.bounds.gate)
})
test("estabilidade em trocas repetidas de andar", async (t) => {
    const [p] = await party(t, "depth")
    await click(p, /Grupo completo/i)
    const samples = []
    for (const floor of [1, 5, 10, 25, 50, 100, 1000, 10000]) {
        if (floor !== 1) {
            if (floor <= 50) await click(p, String(floor))
            else {
                p.once("dialog", (d) => d.accept(String(floor)))
                await click(p, /Andar…/i)
            }
        }
        await p.waitForFunction((n) => s.floor === n && !s.loading && s.combatClock.nowMs > 500, floor, { timeout: 60000 })
        const state = await p.evaluate(async () => {
            const frames = []
            let last = performance.now()
            for (let i = 0; i < 20; i++) {
                await new Promise(requestAnimationFrame)
                const now = performance.now()
                frames.push(now - last)
                last = now
            }
            const avg = frames.reduce((a, b) => a + b, 0) / frames.length
            return {
                floor: s.floor,
                level: h.level,
                max: h.maxHealth,
                ad: h.attackDamage,
                ap: h.abilityPower,
                bossRoom: s.expedition.center,
                entrance: { x: h.x, y: h.y },
                companions: s.formation.npc.size,
                enemies: s.enemyTeam.countActive(),
                children: s.children.length,
                textures: s.textures.getTextureKeys().length,
                lights: s.lights.lights.length,
                masks: s.lighting.pipeline?.atlas?.slots.size ?? 0,
                atlases: s.textures.getTextureKeys().filter((k) => k === "dungeon-shadow").length,
                restoreListeners: s.game.renderer.listenerCount("restorewebgl"),
                postUpdate: s.events.listenerCount("postupdate"),
                chunks: s.rig.chunks.size,
                updates: s.events.listenerCount("update"),
                heap: performance.memory?.usedJSHeapSize,
                renderer: s.game.renderer.gl ? "webgl" : "canvas",
                fps: 1000 / avg,
                avgMs: avg,
                p95: frames.sort((a, b) => a - b)[18],
            }
        })
        t.diagnostic(JSON.stringify(state))
        samples.push(state)
        assert.ok(state.chunks <= 16)
        assert.equal(state.postUpdate, samples[0].postUpdate)
        assert.equal(state.lights, samples[0].lights)
        assert.equal(state.masks, samples[0].masks)
        assert.equal(state.restoreListeners, samples[0].restoreListeners)
        if (process.env.WEBGL && ["high", "normal"].includes(process.env.PRESET)) {
            assert.equal(state.atlases, 1)
            assert.ok(state.masks > 0 && state.lights > 0)
        }
        assert.equal(state.level, 1, 'preview floor jumps grant no XP')
        assert.equal(state.companions, 5)
        assert.ok(Number.isFinite(state.max) && state.max > 0)
    }
    if (process.env.DEPTH_REPORT) fs.writeFileSync(process.env.DEPTH_REPORT, JSON.stringify(samples, null, 2) + "\n")
})
