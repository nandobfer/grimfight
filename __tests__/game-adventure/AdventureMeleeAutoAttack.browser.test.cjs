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
            foe.on("damage-taken", () => log.push({ at: s.combatClock.nowMs, facing: u.facing, target: u.target === foe }))
            u.on("afterAttack", () => log.push({ at: s.combatClock.nowMs, facing: u.facing, target: u.target === foe, after: true }))
            s.view = undefined
        },
        [index, dx],
    )
}
/** Hits recorded from now on, read on the game's own afterAttack events. */
async function hitsAfter(p, ms = 2500) {
    const start = await p.evaluate(() => log.length)
    await p.waitForTimeout(ms)
    return p.evaluate((start) => log.slice(start).filter((e) => e.after), start)
}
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
const stick = (p, x, y) =>
    p.evaluate(
        ([x, y]) => {
            const pad = {
                setPointerCapture() {},
                releasePointerCapture() {},
                hasPointerCapture: () => true,
                style: { setProperty() {}, removeProperty() {} },
                getBoundingClientRect: () => ({ left: 40, top: 120, width: 100, height: 100 }),
            }
            const t = s.controls.touch
            if (!t.vector("aim")) {
                t.start("aim", 77, pad)
                s.controls.stick("aim")
            }
            t.update("aim", 77, 90 + x * 50, 170 + y * 50)
        },
        [x, y],
    )

test("desktop: Maximus ataca sozinho sem mira e com o mouse no vazio", async (t) => {
    const [p] = await party(t, "melee-desktop", false, "Maximus")
    await stage(p)
    await p.evaluate(() => s.game.canvas.dispatchEvent(new PointerEvent("pointerleave")))
    const idle = await hitsAfter(p)
    t.diagnostic(JSON.stringify({ step: "sem mira", hits: idle }))
    assert.ok(idle.length > 0 && idle.every((e) => e.target && e.facing === "right"))
    await shot(p, "desktop-sem-mira")
    await mouseAt(p, -150, 0)
    const away = await hitsAfter(p)
    t.diagnostic(JSON.stringify({ step: "mouse no vazio", hits: away, aim: await p.evaluate(() => s.encounter.command) }))
    assert.ok(away.length > 0 && away.every((e) => e.target && e.facing === "right"))
    await shot(p, "desktop-mouse-vazio")
    await mouseAt(p, 40, 0)
    const aimed = await hitsAfter(p)
    assert.ok(aimed.length > 0)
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
        t.diagnostic(JSON.stringify({ step: "fora do alcance", hits: far.length }))
        assert.equal(far.length, 0)
    }
    await shot(p, "desktop-fora-do-alcance")
})

test("toque: direcional solto ataca, mira para fora segura e mira no alvo ataca", async (t) => {
    const [p] = await party(t, "touch-melee", false, "Maximus")
    await stage(p)
    const loose = await hitsAfter(p)
    t.diagnostic(JSON.stringify({ step: "direcional solto", hits: loose }))
    assert.ok(loose.length > 0 && loose.every((e) => e.target && e.facing === "right"))
    await shot(p, "toque-solto")
    await stick(p, -1, 0)
    await p.waitForTimeout(800)
    const held = await hitsAfter(p, 2000)
    const state = await p.evaluate(() => ({ target: !!h.target, command: s.encounter.command }))
    t.diagnostic(JSON.stringify({ step: "mira para fora", hits: held.length, ...state }))
    assert.equal(held.length, 0)
    assert.equal(state.target, false)
    await shot(p, "toque-mira-fora")
    await stick(p, 1, 0)
    const aimed = await hitsAfter(p)
    assert.ok(aimed.length > 0)
    await p.evaluate(() => s.controls.touch.end("aim", 77))
    const again = await hitsAfter(p)
    t.diagnostic(JSON.stringify({ step: "soltou de novo", hits: again.length }))
    assert.ok(again.length > 0)
})

test("cooperativo: o anfitrião aplica a regra ao convidado corpo a corpo", { skip: !process.env.LOCAL_SIGNAL }, async (t) => {
    const [a, b] = await party(t, "melee-coop", true, "Maximus", "Grok")
    await stage(a, 1)
    const guest = () => a.evaluate(() => ({ target: s.party[1].unit.target === foe, facing: s.party[1].unit.facing }))
    await b.evaluate(() => s.game.canvas.dispatchEvent(new PointerEvent("pointerleave")))
    await wait(a, () => s.party[1].unit.target === foe)
    t.diagnostic(JSON.stringify({ step: "convidado sem mira", ...(await guest()) }))
    const loose = await hitsAfter(a)
    assert.ok(loose.length > 0)
    await shot(b, "coop-convidado")
    await stick(b, -1, 0)
    await a.waitForTimeout(800)
    const held = await hitsAfter(a, 2000)
    t.diagnostic(JSON.stringify({ step: "convidado mira para fora", hits: held.length, ...(await guest()) }))
    assert.equal(held.length, 0)
})
