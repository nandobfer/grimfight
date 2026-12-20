const test = require("node:test")
const assert = require("node:assert/strict")
const { party, wait, click } = require("./economyBrowser.cjs")
process.env.EXPEDITION_PREVIEW = "1"
process.env.DUNGEON_SIZE = "Grande"
process.env.DUNGEON_SEED = "14"
test("andar grande explorado com seis combatentes e sincronização completa", async (t) => {
    const [p, q] = await party(t, "grande", true, "Maximus")
    await click(p, /Grupo completo/i)
    await wait(q, () => s.formation.npc.size === 4)
    const profile = await p.evaluate(async () => {
        const { AdventurePersistence } = await import("/src/game/systems/Adventure/Expedition/AdventurePersistence.ts")
        const db = new AdventurePersistence(s.economy.authority.loot.catalog)
        for (const r of s.layout.rooms) s.sight.update({ x: r.x * 64 + 32, y: r.y * 64 + 32 })
        const memory = s.sight.snapshot().length,
            heap = performance.memory?.usedJSHeapSize
        const metrics = { total: [], read: [], serialize: [], capture: [], write: [], sizes: [] }
        const original = Storage.prototype.getItem,
            set = Storage.prototype.setItem
        let start
        try {
            Storage.prototype.getItem = function (key) {
                // The revision check is the writer's first access after capturing live actors.
                if (start !== undefined && key === db.key) {
                    metrics.capture.push(performance.now() - start)
                    start = undefined
                }
                return original.call(this, key)
            }
            Storage.prototype.setItem = function (k, v) {
                const t = performance.now()
                set.call(this, k, v)
                metrics.write.push(performance.now() - t)
            }
            for (let i = 0; i < 10; i++) {
                const begin = performance.now()
                start = begin
                if (!s.flushSave()) throw Error(s.expedition.saveError)
                const written = performance.now(),
                    save = db.read(),
                    read = performance.now(),
                    json = JSON.stringify(save)
                metrics.total.push(written - begin)
                metrics.read.push(read - written)
                metrics.serialize.push(performance.now() - read)
                metrics.sizes.push(new Blob([json]).size)
            }
        } finally {
            Storage.prototype.getItem = original
            Storage.prototype.setItem = set
        }
        const packets = [],
            send = s.session.send
        try {
            s.session.send = function (...args) {
                packets.push(new Blob([JSON.stringify(args)]).size)
                return send.apply(this, args)
            }
            s.session.onPacket("host", { kind: "sync", data: s.party[1].encounter.playerId }, false)
        } finally {
            s.session.send = send
        }
        const frames = [],
            startRevision = db.read().revision,
            begin = performance.now()
        let last = begin
        await new Promise((resolve) => {
            const step = () => {
                const now = performance.now()
                frames.push(now - last)
                last = now
                if (now - begin >= 5000) {
                    s.events.off("postupdate", step)
                    resolve()
                }
            }
            s.events.on("postupdate", step)
        })
        const avg = (values) => values.reduce((x, y) => x + y, 0) / values.length
        return {
            memory,
            heap,
            frames: frames.length,
            avgFrame: avg(frames),
            maxFrame: Math.max(...frames),
            writes: db.read().revision - startRevision,
            packets: packets.length,
            totalBytes: packets.reduce((x, y) => x + y, 0),
            maxPacket: Math.max(...packets),
            ...Object.fromEntries(Object.entries(metrics).map(([k, v]) => [k, avg(v)])),
        }
    })
    t.diagnostic(JSON.stringify(profile))
    assert.ok(Number.isFinite(profile.capture) && profile.writes > 0)
    assert.ok(profile.maxPacket > 0 && profile.maxPacket < 60000)
    assert.ok(profile.sizes < 5 * 1024 * 1024)
    await wait(q, (n) => s.sight.explored.reduce((x, y) => x + y, 0) >= n, profile.memory)
})
