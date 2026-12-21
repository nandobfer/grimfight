const { test } = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const { party, click, wait } = require("./economyBrowser.cjs")
process.env.EXPEDITION_PREVIEW = "1"
const dir = process.env.COMBAT_DIR
const record = !!process.env.ADVENTURE_SHOTS
test("Megamin: combate do primeiro andar", async (t) => {
    fs.mkdirSync(dir, { recursive: true })
    const [p] = await party(t, "Megamin", false, "Megamin")
    for (const n of [/Grupo completo/i, /Equipamentos/i, /Antessala/i]) await click(p, n)
    await wait(p, () => s.geometry.interaction.near?.bounds.gate)
    await p.keyboard.press("e")
    await click(p, /^Enfrentar$/i)
    await wait(p, () => s.expedition.flow.phase === "battle")
    const result = await p.evaluate(async (record) => {
        const times = [],
            costs = {},
            captures = {},
            previous = new WeakMap()
        let last = performance.now(),
            peak = 0
        for (const [o, key, name] of [
            [s.sight, "update", "vision"],
            [s.fog, "sync", "fog"],
            [s.lighting, "sync", "lighting"],
        ]) {
            const fn = o[key]
            costs[name] = 0
            o[key] = function (...args) {
                const start = performance.now()
                const r = fn.apply(this, args)
                costs[name] += performance.now() - start
                return r
            }
        }
        const sample = s.controls.sample.bind(s.controls)
        s.controls.sample = (...args) => {
            sample(...args)
            const k = s.expedition.king,
                c = s.encounter.command
            if (!c || !k) return
            const x = k.x - h.x,
                y = k.y - h.y,
                d = Math.max(1, Math.hypot(x, y))
            c.aimX = x / d
            c.aimY = y / d
        }
        return await new Promise((resolve, reject) => {
            const start = last
            s.events.on("postupdate", () => {
                const now = performance.now(),
                    k = s.expedition.king
                times.push(now - last)
                last = now
                peak = Math.max(peak, s.lights.lights.length)
                const capture = (key, o, value, lamp) => {
                    const old = previous.get(o)
                    previous.set(o, value)
                    if (captures[key] || old === undefined || old === value || k.health >= k.maxHealth) return
                    const info = {
                        hp: k.health,
                        max: k.maxHealth,
                        clock: s.combatClock.nowMs,
                        old,
                        value,
                        radius: lamp?.radius,
                        intensity: lamp?.intensity,
                    }
                    s.game.events.once("postrender", () => {
                        const canvas = document.createElement("canvas")
                        canvas.width = s.game.canvas.width
                        canvas.height = s.game.canvas.height
                        const ctx = canvas.getContext("2d")
                        ctx.drawImage(s.game.canvas, 0, 0)
                        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data
                        let bright = 0
                        for (let i = 0; i < pixels.length; i += 4) if (pixels[i] > 170 && pixels[i + 1] < pixels[i] * 0.8) bright++
                        if (bright > 20) captures[key] = { info: { ...info, bright }, url: canvas.toDataURL() }
                    })
                }
                if (record) {
                    const strike = s.expedition.boss.strike
                    if (strike && s.expedition.markers.visible) capture("strike", strike, strike.remaining)
                    for (const [o] of s.lighting.effects) {
                        if (!o.active || !o.visible || o.cameraFilter || !o.alpha || !o.scaleX || !o.scaleY) continue
                        const lamp = s.lighting.lamps.get(o)
                        if (!s.lighting.simplified && (!lamp || lamp.x !== o.x || lamp.y !== o.y)) continue
                        if (["fx-fireball", "explosion"].includes(o.texture.key)) capture(o.texture.key, o, o.frame.name, lamp)
                    }
                }
                if (record ? Object.keys(captures).length === 3 : times.length >= 90 && k.health < k.maxHealth) {
                    const mean = (now - start) / times.length
                    times.sort((a, b) => a - b)
                    resolve({
                        captures,
                        frames: times.length,
                        mean,
                        fps: 1000 / mean,
                        percentiles: [0.5, 0.95, 0.99].map((q) => times[Math.floor(q * times.length)]),
                        costs,
                        peak,
                        hp: k.health,
                        max: k.maxHealth,
                        renderer: s.game.renderer.type,
                    })
                } else if (now - start > 600000 || s.expedition.flow.phase !== "battle")
                    reject(Error(JSON.stringify([Object.keys(captures), times.length, k.health, h.health])))
            })
        })
    }, record)
    assert.ok(result.hp < result.max)
    for (const [key, shot] of Object.entries(result.captures)) {
        fs.writeFileSync(`${dir}/${key}.png`, Buffer.from(shot.url.split(",")[1], "base64"))
        delete shot.url
    }
    fs.writeFileSync(`${dir}/${record ? "captures" : "combat"}.json`, JSON.stringify(result, null, 2))
})
