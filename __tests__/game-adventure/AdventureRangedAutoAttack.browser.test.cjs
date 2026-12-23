// GRI-234: every hero attacks on their own. Laherce covers the ranged heroes on desktop, touch and as a guest.
const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, shot, wait } = require("./economyBrowser.cjs")
const { mouseAt, touchSticks } = require("./autoAttackBrowser.cjs")

/** Keeps two sturdy, still enemies: `foe` at (dx, dy) from the unit and `other` far away. Counts shots at release and damage on contact. */
async function stage(p, index = 0, dx = 130, dy = 0) {
    await p.evaluate(
        ([index, dx, dy]) => {
            const u = (window.shooter = s.party[index].unit)
            for (const { unit } of s.party) unit.maxHealth = unit.health = 1e9
            const [foe, other, ...rest] = s.enemyTeam.getChildren().filter((e) => e.active && e.health > 0)
            for (const e of rest) e.teleportTo(u.x + 5000, u.y + 5000)
            for (const e of [foe, other]) Object.assign(e, { maxHealth: 1e9, health: 1e9, speed: 0, baseSpeed: 0, attackLocked: true })
            foe.teleportTo(u.x + dx, u.y + dy)
            other.teleportTo(u.x + 5000, u.y + 5000)
            Object.assign(window, { foe, other, shots: [], blows: [] })
            const land = u.landAttack
            u.landAttack = function () {
                const victim = this.target
                shots.push({ at: Math.round(s.combatClock.nowMs), facing: this.facing, victim: victim === foe ? "foe" : victim === other ? "other" : "none" })
                return land.call(this)
            }
            for (const [name, e] of Object.entries({ foe, other }))
                e.on("damage-taken", (amount, attacker) => blows.push({ name, amount, hero: attacker === u }))
            s.view = undefined
        },
        [index, dx, dy],
    )
}
/** Lets the fight itself advance: a busy machine runs far fewer combat milliseconds than wall milliseconds. */
async function fight(p, ms) {
    const from = await p.evaluate(() => s.combatClock.nowMs)
    await p.waitForFunction((until) => s.combatClock.nowMs >= until, from + ms, { timeout: 120000 })
}
const settle = (p) => fight(p, 1200)
/** Shots released by the hero, damage dealt by the hero to each enemy and the health they really lost. */
async function volley(p, ms = 3000, paused = false) {
    const start = await p.evaluate(() => ({ at: s.combatClock.nowMs, shots: shots.length, blows: blows.length, foe: foe.health, other: other.health }))
    await (paused ? p.waitForTimeout(ms) : fight(p, ms))
    return p.evaluate((start) => {
        const dealt = (name) => blows.slice(start.blows).reduce((sum, b) => sum + (b.hero && b.name === name ? b.amount : 0), 0)
        const { command } = s.party.find((m) => m.unit === shooter).encounter
        return {
            combatMs: Math.round(s.combatClock.nowMs - start.at),
            shots: shots.slice(start.shots),
            foe: { dealt: dealt("foe"), lost: start.foe - foe.health },
            other: { dealt: dealt("other"), lost: start.other - other.health },
            gap: Math.round(Math.hypot(foe.x - shooter.x, foe.y - shooter.y)),
            range: Math.round(shooter.calculateAttackRange()),
            aim: command && [command.aimX, command.aimY, command.aimSource],
            target: shooter.target === foe ? "foe" : shooter.target === other ? "other" : "none",
        }
    }, start)
}
const struck = (r, name = "foe") => r.shots.length > 0 && r.shots.some((x) => x.victim === name) && r[name].dealt > 0 && r[name].lost > 0
const spared = (r) => r.shots.length === 0 && r.foe.dealt === 0 && r.other.dealt === 0
/** Records every snapshot the host sends and what the guest shows right after applying that same snapshot. */
async function mirror(a, b, ids) {
    await b.evaluate(([foe, shooter]) => {
        window.applied = []
        const r = s.replication
        const apply = r.applyWorld
        r.applyWorld = function (f) {
            apply.call(this, f)
            const e = r.actors[foe], u = r.actors[shooter], view = s.camera.worldView
            applied.push({
                seq: f.seq, id: e.id, health: e.health, target: r.actors.indexOf(u.target), facing: u.facing, local: u === h,
                shots: [...r.combat.displayed].map(([id, o]) => ({
                    id, key: o.texture.key, x: o.x, y: o.y, simulated: !!o.body,
                    shown: o.active && o.visible && o.alpha > 0 && view.contains(o.x, o.y),
                })),
            })
        }
    }, ids)
    await a.evaluate(([foeIndex]) => {
        window.sent = []
        const { session, combat } = s.replication
        const send = session.send
        session.send = function (kind, data, ...rest) {
            if (kind === "frame") {
                const row = data.actors.find((x) => x[0] === foeIndex)
                const arrows = [...combat.tracked].filter(([o]) => o.owner === shooter && o.shot === "basic").map(([, id]) => id)
                if (row) sent.push({
                    seq: data.seq, id: foe.id, health: row[3], foeIndex, from: [shooter.x, shooter.y], to: [foe.x, foe.y],
                    arrows: data.shots.filter((x) => arrows.includes(x[0])).map(([id, key, , x, y]) => ({ id, key, x, y })),
                })
            }
            return send.call(this, kind, data, ...rest)
        }
    }, ids)
}
/** The same skeleton, target, health and arrow of Laherce on both screens, snapshot by snapshot. */
function compareScreens(sent, applied, lost, log) {
    const host = new Map(sent.map((f) => [f.seq, f]))
    const pairs = applied.filter((f) => host.has(f.seq)).map((guest) => ({ guest, host: host.get(guest.seq) }))
    assert.ok(pairs.length > 1)
    const flights = new Map()
    for (const { guest, host } of pairs) {
        assert.equal(guest.id, host.id)
        assert.equal(guest.health, host.health, `vida no quadro ${guest.seq}`)
        for (const arrow of host.arrows) {
            const drawn = guest.shots.find((x) => x.id === arrow.id)
            assert.ok(drawn && drawn.key === arrow.key && !drawn.simulated, `flecha ${arrow.id} no quadro ${guest.seq}`)
            if (!drawn.shown) continue
            const [low, high] = [host.from[0], host.to[0]]
            // Drawn on the straight path between Laherce and the skeleton.
            assert.ok(drawn.x > low - 40 && drawn.x < high + 40 && Math.abs(drawn.y - host.from[1]) < 40, JSON.stringify({ drawn, host }))
            flights.set(arrow.id, [...(flights.get(arrow.id) ?? []), Math.round(drawn.x)])
        }
    }
    const last = pairs.at(-1)
    const shown = pairs[0].guest.health - last.guest.health
    const paths = [...flights.values()]
    log("mesmos quadros nas duas telas", { frames: pairs.length, skeleton: last.guest.id, guestLost: shown, hostLost: lost, target: last.guest.target, arrows: Object.fromEntries(flights) })
    assert.ok(shown >= lost - 0.01 && lost > 0)
    assert.ok(last.guest.local && last.guest.target === last.host.foeIndex && last.guest.facing === "right")
    assert.ok(paths.some((xs) => xs.length > 1 && xs.at(-1) > xs[0]) && paths.every((xs) => xs.every((x, i) => !i || x >= xs[i - 1])))
}
const leave = (p) => p.evaluate(() => s.game.canvas.dispatchEvent(new PointerEvent("pointerleave")))
const reporter = (t) => (step, data) => t.diagnostic(JSON.stringify({ step, ...data }))

test("desktop: Laherce atira sozinho e a mira escolhe o alvo", async (t) => {
    const log = reporter(t)
    const [p] = await party(t, "ranged-desktop", false, "Laherce")
    await stage(p)
    await leave(p)
    const idle = await volley(p)
    log("sem mira", idle)
    assert.ok(idle.gap > 64 && idle.gap <= idle.range)
    assert.ok(struck(idle) && idle.shots.every((x) => x.facing === "right"))
    await shot(p, "desktop-sem-mira")
    await mouseAt(p, -150, 0)
    const empty = await volley(p)
    log("mouse no vazio", empty)
    assert.equal(empty.aim[2], "mouse")
    assert.ok(empty.aim[0] < 0 && struck(empty) && empty.shots.every((x) => x.facing === "right"))
    await shot(p, "desktop-mouse-vazio")
    await p.evaluate(() => other.teleportTo(h.x - 130, h.y))
    await mouseAt(p, -130, 0)
    await settle(p)
    const chosen = await volley(p)
    log("mira em outro inimigo", chosen)
    assert.ok(struck(chosen, "other") && chosen.shots.every((x) => x.victim === "other" && x.facing === "left"))
    await shot(p, "desktop-mira-outro")
    await p.evaluate(() => other.teleportTo(h.x + 5000, h.y + 5000))
    await leave(p)
    await settle(p)
    const from = await p.evaluate(() => h.x)
    await p.keyboard.down("a")
    await p.waitForFunction((from) => h.x < from - 10 && h.attacking, from)
    const walking = await p.evaluate(() => ({ moving: h.moving, vx: h.body.velocity.x, facing: h.facing, target: h.target === foe }))
    await p.keyboard.up("a")
    log("andando para longe", walking)
    assert.ok(walking.vx < 0)
    assert.deepEqual([walking.moving, walking.facing, walking.target], [true, "right", true])
    await shot(p, "desktop-recuando")
    await p.keyboard.press("i")
    await wait(p, () => s.party[0].controller.browsing)
    await p.waitForTimeout(1500)
    const bag = await volley(p, 2000, true)
    log("mochila aberta", bag)
    assert.ok(spared(bag))
    await p.keyboard.press("Escape")
    await wait(p, () => !s.party[0].controller.browsing)
    const back = await volley(p)
    log("mochila fechada", back)
    assert.ok(struck(back))
    await p.evaluate(() => foe.teleportTo(h.x + h.calculateAttackRange() + 20, h.y))
    await settle(p)
    const far = await volley(p, 2000)
    log("fora do alcance", far)
    assert.ok(far.gap > far.range && spared(far))
    await shot(p, "desktop-fora-do-alcance")
})

test("desktop: a porta fechada protege o inimigo e abri-la libera o ataque", async (t) => {
    const log = reporter(t)
    const [p] = await party(t, "ranged-door", false, "Laherce")
    await stage(p)
    await leave(p)
    const door = await p.evaluate(() => {
        const i = s.geometry.doors.findIndex((d) => d.available() && !d.bounds.gate)
        const d = s.geometry.doors[i].bounds
        const x = d.x + d.width / 2,
            y = d.y + d.height / 2
        const along = d.width < d.height ? [d.width / 2 + 40, 0] : [0, d.height / 2 + 40]
        h.teleportTo(x - along[0], y - along[1])
        foe.teleportTo(x + along[0], y + along[1])
        s.view = undefined
        return { i, ...d }
    })
    await settle(p)
    const closed = await volley(p, 2000)
    log("porta fechada", { door, ...closed })
    assert.ok(closed.gap <= closed.range && spared(closed))
    await shot(p, "desktop-porta-fechada")
    await p.evaluate((i) => s.geometry.doors[i].activate(), door.i)
    await settle(p)
    const open = await volley(p)
    log("porta aberta", open)
    assert.ok(struck(open))
    await shot(p, "desktop-porta-aberta")
})

test("toque: Laherce atira com o direcional solto e segura com a mira para fora", async (t) => {
    const log = reporter(t)
    Object.assign(process.env, { WIDTH: "844", HEIGHT: "390" })
    t.after(() => {
        delete process.env.WIDTH
        delete process.env.HEIGHT
    })
    const [p] = await party(t, "touch-ranged", false, "Laherce")
    await stage(p)
    const stick = await touchSticks(p)
    const loose = await volley(p)
    log("direcional solto", loose)
    assert.ok(struck(loose) && loose.shots.every((x) => x.facing === "right"))
    await shot(p, "toque-solto")
    await stick.aim(-1, 0)
    await settle(p)
    const held = await volley(p, 2000)
    log("mira para fora", held)
    assert.ok(spared(held) && held.target === "none")
    await shot(p, "toque-mira-fora")
    await stick.aim(1, 0)
    const aimed = await volley(p)
    log("mira no inimigo", aimed)
    assert.ok(struck(aimed))
    await stick.release()
    const again = await volley(p)
    log("soltou", again)
    assert.ok(struck(again))
    const from = await p.evaluate(() => h.x)
    await stick.move(-1, 0)
    await p.waitForFunction((from) => h.x < from - 10 && h.attacking, from)
    const walking = await p.evaluate(() => ({ moving: h.moving, facing: h.facing, target: h.target === foe }))
    log("só o direcional esquerdo", walking)
    assert.deepEqual(walking, { moving: true, facing: "right", target: true })
    await shot(p, "toque-andando")
    await stick.aim(-1, 0)
    await p.waitForFunction(() => h.moving && !h.target && h.facing === "left")
    await stick.release()
})

test("cooperativo: o anfitrião atira pelo convidado à distância", { skip: !process.env.LOCAL_SIGNAL }, async (t) => {
    const log = reporter(t)
    // The guest's sticks are driven through CDP touch events, which only Chromium offers.
    const guestEngine = process.env.CHROMIUM_GUEST
    process.env.CHROMIUM_GUEST = "1"
    t.after(() => {
        if (guestEngine === undefined) delete process.env.CHROMIUM_GUEST
        else process.env.CHROMIUM_GUEST = guestEngine
    })
    const [a, b] = await party(t, "touch-ranged-coop", true, "Maximus", "Laherce")
    assert.equal(b.context().browser().browserType().name(), "chromium")
    await stage(a, 1, 5000, 5000)
    await settle(a)
    const far = await volley(a, 1500)
    log("fora do alcance", far)
    assert.ok(spared(far))
    await a.evaluate(() => foe.teleportTo(shooter.x + 130, shooter.y))
    const ids = await a.evaluate(() => [foe, shooter].map((u) => s.replication.actors.indexOf(u)))
    await wait(b, (i) => s.replication.actors[i]?.visible && s.replication.actors[i].maxHealth === 1e9, ids[0])
    await mirror(a, b, ids)
    const loose = await volley(a)
    const apart = await a.evaluate(() => ({ host: Math.hypot(foe.x - h.x, foe.y - h.y), reach: h.calculateAttackRange() }))
    log("convidado sem mira", { ...loose, ...apart })
    assert.ok(apart.host > apart.reach)
    assert.ok(struck(loose) && loose.shots.every((x) => x.facing === "right"))
    assert.ok(Math.abs(loose.foe.dealt - loose.foe.lost) < 0.01)
    // The guest must have applied a snapshot taken after the measured damage.
    const settled = await a.evaluate(() => ({ seq: s.replication.tick, health: foe.health }))
    await wait(b, ({ seq, health }) => applied.some((f) => f.seq > seq && f.health <= health), settled)
    compareScreens(await a.evaluate(() => sent), await b.evaluate(() => applied), loose.foe.lost, log)
    await shot(b, "coop-convidado")
    await shot(a, "coop-anfitriao")
    await a.evaluate(() => other.teleportTo(shooter.x, shooter.y - 100))
    await mouseAt(b, 0, -100)
    await settle(a)
    const chosen = await volley(a)
    log("convidado mira em outro", chosen)
    assert.equal(chosen.aim[2], "mouse")
    assert.ok(struck(chosen, "other") && chosen.shots.every((x) => x.victim === "other"))
    await a.evaluate(() => other.teleportTo(shooter.x + 5000, shooter.y + 5000))
    const stick = await touchSticks(b)
    await stick.aim(-1, 0)
    await settle(a)
    const held = await volley(a, 2000)
    log("convidado mira para fora", held)
    assert.ok(spared(held))
    await stick.release()
    const again = await volley(a)
    log("convidado soltou", again)
    assert.ok(struck(again))
    await b.keyboard.press("i")
    await wait(a, () => s.party[1].controller.browsing)
    await settle(a)
    const bag = await volley(a, 2000)
    log("mochila do convidado", bag)
    assert.ok(spared(bag))
})
