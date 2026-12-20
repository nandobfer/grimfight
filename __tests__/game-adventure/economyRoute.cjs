const assert = require("node:assert/strict")

// Pequena 12: entrada 8 → 9 → 10 → tesouro 11. Retorno pela entrada até a loja 0.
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
        const timer = setTimeout(() => finish(Error(`${s.session?.id}: ${axis}=${goal}, posição ${h.x},${h.y}`)), 60000)
        s.events.on("postupdate", step)
    }), [axis, goal])
}

async function travel(pages, shop) {
    const [host] = pages
    if (!shop) await host.evaluate(() => {
        // Isolate navigation from combat; walls, door collisions and interaction stay live.
        for (const enemy of s.enemyTeam.getChildren()) enemy.frozen = true
        if (s.layout.room("entrada").id !== 8 || s.geometry.doors.some(d => d.open)) throw Error("Entrada inesperada")
    })
    const path = shop ? [['y',1984],['x',1952],['y',1856],['x',384],['y',1184],['x',352],['y',416],['x',416]] : [['y',1856],['x',1952],['y',2000],['x',2744]]
    for (const [axis, goal] of path) await Promise.all(pages.map(page => walk(page, axis, goal)))
    for (const p of pages) {
        assert.equal(await p.evaluate(ids => ids.every(id => s.geometry.doors.find(d => d.id === id).open), shop ? [0] : [5,7,4]), true)
        await aim(p, shop ? "shop" : "chest:11")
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
async function contest(a, b, key, expectedRefusal) {
    // A chest can scatter its drops beyond reach of the opening position.
    if (key.startsWith('drop:')) {
        const drop = await a.evaluate(key => ec.market.ground.find(d => d.id === key), key)
        await Promise.all([a, b].map(async p => {
            if (await p.evaluate(key => s.economy.world.nearby(h, key), key)) return
            await walk(p, 'y', drop.y)
            await walk(p, 'x', drop.x)
        }))
    }
    await Promise.all([a, b].map(p => aim(p, key)))
    await b.evaluate(() => {
        delete window.deliver
        const send = s.session.send
        s.session.send = function (kind, ...args) {
            if (kind !== "economy") return send.call(this, kind, ...args)
            this.send = send
            window.contested = { id: args[0].action.id, seq: args[0].seq }
            window.deliver = () => send.call(this, kind, ...args)
        }
    })
    await b.keyboard.press("e")
    await b.waitForFunction(() => window.deliver)
    const { id, seq } = await b.evaluate(() => contested)
    assert.equal(id, key)
    await a.keyboard.press("e")
    await a.waitForFunction(key => s.economy.world.objects.get(key)?.open ?? true, key)
    assert.ok(Number.isSafeInteger(seq) && seq > 0)
    await b.evaluate(async seq => {
        const { EventBus } = await import('/src/game/tools/EventBus.ts')
        // The first pickup also updates the guest's wallet, with an earlier sequence.
        delete window.contestReply
        const receive = state => {
            if (state.seq !== seq) return
            EventBus.off('adventure-economy', receive)
            window.contestReply = { seq: state.seq, message: state.message }
        }
        EventBus.on('adventure-economy', receive)
        window.stopContest = () => EventBus.off('adventure-economy', receive)
    }, seq)
    try {
        await b.evaluate(() => deliver())
        if (expectedRefusal) {
            // Replay the same sequence without feedback before reading the captured refusal.
            await b.waitForFunction(seq => ec.seq === seq, seq)
            await a.evaluate(() => s.economy.sync())
            await b.waitForFunction(seq => ec.seq === seq && ec.full && !ec.message, seq)
        }
        const reply = await b.waitForFunction(() => window.contestReply)
        try {
            const captured = await reply.jsonValue()
            assert.equal(captured.seq, seq)
            if (expectedRefusal) assert.equal(captured.message, expectedRefusal)
        } finally {
            await reply.dispose()
        }
    } finally {
        await b.evaluate(() => {
            stopContest()
            delete window.stopContest
            delete window.contestReply
        })
    }
}

module.exports = { travel, aim, contest,walk }
