const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party } = require("./economyBrowser.cjs")
process.env.DUNGEON_SEED = "42"
process.env.PRESET = "normal"
process.env.LOCAL_SIGNAL = "1"
test("duas fontes, memória autoritativa após reconexão e espectador", async (t) => {
    const [a, b] = await party(t, "lights", true, "Megumin")
    const wait = (p, f, arg) => p.waitForFunction(f, arg, { timeout: 90000 })
    const sources = (p, n) => wait(p, (n) => s.sight.sources.size === n && (!s.game.renderer.gl || s.lighting.lamps.size === n), n)
    await sources(a, 2)
    await sources(b, 2)
    await a.evaluate(() => {
        const door = s.geometry.doors.find((d) => !d.bounds.gate),
            r = door.bounds
        const dx = r.width === 64 ? 85 : 0,
            dy = dx ? 0 : 85
        for (const [i, p] of s.party.entries())
            p.unit.teleportTo(r.x + r.width / 2 + dx * (2 * i - 1), r.y + r.height / 2 + dy * (2 * i - 1))
        s.view = undefined
    })
    for (const p of [a, b])
        await wait(p, () => {
            const [u, v] = s.party.map((p) => p.unit)
            return !s.sight.sees(u, v) && [u, v].every((p) => s.sight.sources.has(p)) && s.sight.faceMemory.some(Boolean)
        })
    const memory = await a.evaluate(() => Array.from(s.sight.faceMemory.entries()).filter(([, v]) => v))
    await b.evaluate(() => {
        window.unseen = s.sight.explored.findIndex((x) => !x)
        s.sight.faceMemory[unseen * 32] = -1
        s.session.net.links.get("host").channels.get("state").close()
    })
    await wait(b, () => !s.session.deadline && s.replication.ready && s.sight.faceMemory[unseen * 32] === 0)
    await wait(b, (rows) => rows.every(([k, bits]) => (s.sight.faceMemory[k] & bits) === bits), memory)
    assert.ok(memory.length)
    await a.evaluate(() => {
        const u = s.party[1].unit
        u.teleportTo(h.x + 32, h.y)
        u.health = 0
        u.die()
    })
    await sources(a, 1)
    await sources(b, 1)
    await wait(a, () => s.geometry.interaction.near?.label?.toLowerCase().includes("reanim"))
    await a.keyboard.press("e")
    await sources(a, 2)
    await sources(b, 2)
    t.diagnostic(`reposição de ${memory.length} linhas de faces confirmada`)
})
