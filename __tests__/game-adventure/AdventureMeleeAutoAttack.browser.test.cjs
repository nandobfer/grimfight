// GRI-225: melee heroes strike the enemy in reach on their own; a touch aim pointed elsewhere still holds them back.
const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, shot, wait } = require("./economyBrowser.cjs")

/** Parks one sturdy, still enemy beside the unit, keeps every other enemy away and makes the unit unkillable. */
async function stage(p, index = 0, dx = 40) {
    await p.evaluate(
        ([index, dx]) => {
            const u = s.party[index].unit
            u.maxHealth = u.health = 1e9
            const [foe, ...rest] = s.enemyTeam.getChildren().filter((e) => e.active && e.health > 0)
            for (const e of rest) e.teleportTo(u.x + 5000, u.y + 5000)
            foe.teleportTo(u.x + dx, u.y)
            Object.assign(foe, { maxHealth: 1e9, health: 1e9, speed: 0, baseSpeed: 0 })
            window.foe = foe
            window.log = []
            foe.on("damage-taken", (amount, attacker) =>
                log.push({ at: s.combatClock.nowMs, facing: u.facing, target: u.target === foe, amount, hero: attacker === u }),
            )
            u.on("afterAttack", () => log.push({ at: s.combatClock.nowMs, facing: u.facing, target: u.target === foe, after: true }))
            s.view = undefined
        },
        [index, dx],
    )
}
/** Swings read on the game's afterAttack events, the damage the hero dealt to the foe and the foe's real health loss. */
async function hitsAfter(p, ms = 2500) {
    const start = await p.evaluate(() => ({ at: log.length, health: foe.health }))
    await p.waitForTimeout(ms)
    return p.evaluate((start) => {
        const events = log.slice(start.at)
        const hits = events.filter((e) => e.after)
        hits.damage = events.filter((e) => !e.after && e.hero).reduce((sum, e) => sum + e.amount, 0)
        hits.lost = start.health - foe.health
        return { hits, damage: hits.damage, lost: hits.lost }
    }, start)
}
const struck = ({ hits, damage, lost }) => hits.length > 0 && damage > 0 && lost > 0
const spared = ({ hits, damage }) => hits.length === 0 && damage === 0
async function mouseAt(p, dx, dy) {
    const point = await p.evaluate(
        ([dx, dy]) => {
            const r = s.game.canvas.getBoundingClientRect()
            return [r.x + (r.width * (h.x + dx - s.view.x)) / s.view.width, r.y + (r.height * (h.y + dy - s.view.y)) / s.view.height]
        },
        [dx, dy],
    )
    await p.mouse.move(...point)
}
/** Right-stick gestures through real touch events on the canvas (the Touch.browser.test.cjs pattern). */
async function rightStick(p) {
    const cdp = await p.context().newCDPSession(p)
    const base = await p.evaluate(() => {
        const r = s.game.canvas.getBoundingClientRect()
        return { x: Math.round(r.x + r.width * 0.72), y: Math.round(r.y + r.height * 0.62) }
    })
    let down = false
    const send = (type, touchPoints) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints })
    return {
        async aim(x, y) {
            if (!down) await send("touchStart", [{ id: 7, ...base }])
            down = true
            await send("touchMove", [{ id: 7, x: base.x + x * 60, y: base.y + y * 60 }])
            await p.waitForFunction(([x]) => s.encounter.command.aimSource === "touch" && Math.sign(s.encounter.command.aimX) === x, [x])
        },
        async release() {
            await send("touchEnd", [])
            down = false
            await p.waitForFunction(() => !s.controls.touch.vector("aim"))
        },
    }
}

test("desktop: Maximus ataca sozinho sem mira e com o mouse no vazio", async (t) => {
    const [p] = await party(t, "melee-desktop", false, "Maximus")
    await stage(p)
    await p.evaluate(() => s.game.canvas.dispatchEvent(new PointerEvent("pointerleave")))
    const idle = await hitsAfter(p)
    t.diagnostic(JSON.stringify({ step: "sem mira", ...idle }))
    assert.ok(struck(idle) && idle.hits.every((e) => e.target && e.facing === "right"))
    await shot(p, "desktop-sem-mira")
    await mouseAt(p, -150, 0)
    const away = await hitsAfter(p)
    t.diagnostic(JSON.stringify({ step: "mouse no vazio", ...away, aim: await p.evaluate(() => s.encounter.command) }))
    assert.ok(struck(away) && away.hits.every((e) => e.target && e.facing === "right"))
    await shot(p, "desktop-mouse-vazio")
    await mouseAt(p, 40, 0)
    const aimed = await hitsAfter(p)
    assert.ok(struck(aimed))
    await p.evaluate(() => s.game.canvas.dispatchEvent(new PointerEvent("pointerleave")))
    await p.keyboard.down("a")
    await p.waitForFunction(() => h.moving)
    const walking = await p.evaluate(() => ({
        facing: h.facing,
        target: h.target === foe,
        moving: h.moving,
        inRange: Math.hypot(foe.x - h.x, foe.y - h.y) <= h.calculateAttackRange(),
    }))
    t.diagnostic(JSON.stringify({ step: "caminhando para longe", ...walking }))
    if (walking.inRange) assert.deepEqual([walking.facing, walking.target], ["right", true])
    await shot(p, "desktop-caminhando-para-longe")
    await p.waitForTimeout(1200)
    await p.keyboard.up("a")
    await p.evaluate(() => s.game.canvas.dispatchEvent(new PointerEvent("pointerleave")))
    const gone = await p.evaluate(() => Math.hypot(foe.x - h.x, foe.y - h.y) > h.calculateAttackRange())
    if (gone) {
        const far = await hitsAfter(p, 1500)
        t.diagnostic(JSON.stringify({ step: "fora do alcance", ...far }))
        assert.ok(spared(far))
    }
    await shot(p, "desktop-fora-do-alcance")
})

test("toque: direcional solto ataca, mira para fora segura e mira no alvo ataca", async (t) => {
    const [p] = await party(t, "touch-melee", false, "Maximus")
    await stage(p)
    const stick = await rightStick(p)
    const loose = await hitsAfter(p)
    t.diagnostic(JSON.stringify({ step: "direcional solto", ...loose }))
    assert.ok(struck(loose) && loose.hits.every((e) => e.target && e.facing === "right"))
    await shot(p, "toque-solto")
    await stick.aim(-1, 0)
    await p.waitForTimeout(800)
    const held = await hitsAfter(p, 2000)
    const state = await p.evaluate(() => ({ target: !!h.target, command: s.encounter.command }))
    t.diagnostic(JSON.stringify({ step: "mira para fora", ...held, ...state }))
    assert.ok(spared(held))
    assert.equal(state.target, false)
    await shot(p, "toque-mira-fora")
    await stick.aim(1, 0)
    const aimed = await hitsAfter(p)
    t.diagnostic(JSON.stringify({ step: "mira no inimigo", ...aimed, command: await p.evaluate(() => s.encounter.command) }))
    assert.ok(struck(aimed))
    await stick.release()
    const again = await hitsAfter(p)
    t.diagnostic(JSON.stringify({ step: "soltou de novo", ...again, command: await p.evaluate(() => s.encounter.command) }))
    assert.ok(struck(again))
})

test("cooperativo: o anfitrião aplica a regra ao convidado corpo a corpo", { skip: !process.env.LOCAL_SIGNAL }, async (t) => {
    // The guest's right stick is driven through CDP touch events, which only Chromium offers.
    const guestEngine = process.env.CHROMIUM_GUEST
    process.env.CHROMIUM_GUEST = "1"
    t.after(() => {
        if (guestEngine === undefined) delete process.env.CHROMIUM_GUEST
        else process.env.CHROMIUM_GUEST = guestEngine
    })
    const [a, b] = await party(t, "touch-melee-coop", true, "Maximus", "Grok")
    assert.equal(b.context().browser().browserType().name(), "chromium")
    await stage(a, 1)
    const guest = () => a.evaluate(() => ({ target: s.party[1].unit.target === foe, facing: s.party[1].unit.facing }))
    await wait(a, () => s.party[1].unit.target === foe)
    t.diagnostic(JSON.stringify({ step: "convidado sem mira", ...(await guest()) }))
    const loose = await hitsAfter(a)
    t.diagnostic(JSON.stringify({ step: "convidado sem mira: golpes", ...loose }))
    assert.ok(struck(loose))
    await shot(b, "coop-convidado")
    const stick = await rightStick(b)
    await stick.aim(-1, 0)
    await a.waitForTimeout(800)
    const held = await hitsAfter(a, 2000)
    t.diagnostic(JSON.stringify({ step: "convidado mira para fora", ...held, ...(await guest()) }))
    assert.ok(spared(held))
    await stick.release()
    const again = await hitsAfter(a)
    t.diagnostic(JSON.stringify({ step: "convidado soltou", ...again }))
    assert.ok(struck(again))
})
