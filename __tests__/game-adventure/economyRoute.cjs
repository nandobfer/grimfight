const assert = require("node:assert/strict")

// Seed 182: entrance 7 → 8 → treasure detour 9 → merchant 14.
// Release WASD on the rendered frame, including when the guest gets a correction.
async function walk(page, axis, goal) {
    await page.evaluate(([axis, goal]) => new Promise((resolve, reject) => {
        const keys = axis === "x" ? ["KeyA", "KeyD"] : ["KeyW", "KeyS"]
        let held, settled = 0
        const emit = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code }))
        const stop = () => {
            if (held) emit("keyup", held)
            held = undefined
        }
        const finish = (error) => {
            stop()
            clearTimeout(timer)
            s.events.off("postupdate", step)
            if (error) reject(error)
            else resolve()
        }
        const step = () => {
            const near = s.geometry.interaction.near
            if (near && s.geometry.doors.includes(near) && near.available()) {
                emit("keydown", "KeyE")
                emit("keyup", "KeyE")
            }
            const delta = goal - h[axis]
            if (Math.abs(delta) < 20) {
                stop()
                if (++settled >= 5) finish()
                return
            }
            settled = 0
            const key = keys[Number(delta > 0)]
            if (held !== key) {
                stop()
                held = key
                emit("keydown", key)
            }
        }
        const timer = setTimeout(() => finish(Error(`${s.session.id}: ${axis}=${goal}, posição ${h.x},${h.y}`)), 60000)
        s.events.on("postupdate", step)
    }), [axis, goal])
}

async function travel(pages, shop) {
    const [host] = pages
    if (!shop) await host.evaluate(() => {
        // Isolate navigation from combat; walls, door collisions and interaction stay live.
        for (const enemy of s.enemyTeam.getChildren()) enemy.frozen = true
        if (s.layout.room("entrada").id !== 7 || s.geometry.doors.some(d => d.open)) throw Error("Entrada inesperada")
    })
    const path = shop ? [["x", 4160], ["y", 1820]] : [["y", 1152], ["x", 4192], ["y", 1248]]
    for (const [axis, goal] of path) await Promise.all(pages.map(page => walk(page, axis, goal)))
    for (const p of pages) {
        assert.equal(await p.evaluate(ids => ids.every(id => s.geometry.doors.find(d => d.id === id).open), shop ? [7] : [6, 0]), true)
        await aim(p, shop ? "shop" : "chest:9")
    }
}

async function aim(p, key) {
    await p.waitForFunction(key => s.economy.world.objects.has(key), key)
    const [x, y] = await p.evaluate(key => {
        const o = s.economy.world.objects.get(key), v = s.view, r = s.game.canvas.getBoundingClientRect()
        return [r.left + (o.x - v.x) * r.width / v.width, r.top + (o.y - v.y) * r.height / v.height]
    }, key)
    await p.mouse.move(x, y)
    await p.waitForFunction(key => s.geometry.interaction.near?.key === key, key)
}

// Delay the guest request just long enough for both E presses to target the same drop.
async function contest(a, b, key) {
    await Promise.all([a, b].map(p => aim(p, key)))
    await b.evaluate(() => {
        delete window.deliver
        const send = s.session.send
        s.session.send = function (kind, ...args) {
            if (kind !== "economy") return send.call(this, kind, ...args)
            this.send = send
            window.contested = args[0].action.id
            window.deliver = () => send.call(this, kind, ...args)
        }
    })
    await b.keyboard.press("e")
    await b.waitForFunction(() => window.deliver)
    assert.equal(await b.evaluate(() => contested), key)
    await a.keyboard.press("e")
    await a.waitForFunction(key => s.economy.world.objects.get(key)?.open ?? true, key)
    await b.evaluate(() => deliver())
}

module.exports = { travel, aim, contest }
