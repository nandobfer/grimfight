// GRI-229: the Skeleton Cryomancer casts Nevasca from a full mana bar in the Adventure, through the same execution as the Tower.
const test = require("node:test")
const fs = require("node:fs")
const assert = require("node:assert/strict")
const { party, shot } = require("./economyBrowser.cjs")
process.env.EXPEDITION_PREVIEW = "1"
process.env.DUNGEON_SIZE = "Pequena"
process.env.DUNGEON_THEME = "Catedral Congelada"
const dir = process.env.ADVENTURE_SHOTS
if (dir) fs.mkdirSync(dir, { recursive: true })

/** Puts the hero beside one Cryomancer, makes it unkillable and records casts, warnings, hits and freezes. */
async function stage(p) {
    return p.evaluate(() => {
        const foes = s.enemyTeam.getChildren().filter((e) => e.active && e.health > 0)
        const cryo = foes.find((e) => e.name === "skeleton_cryomancer")
        if (!cryo) throw Error("no Cryomancer on this floor")
        h.maxHealth = h.health = 1e9
        for (const e of foes) if (e !== cryo) e.teleportTo(e.x + 9000, e.y + 9000)
        window.cryo = cryo
        window.log = []
        const now = () => Math.round(s.combatClock.nowMs)
        const before = { mana: cryo.mana, maxMana: cryo.maxMana, state: cryo.control.state }
        cryo.on("cast", () => log.push({ at: now(), cast: true, mana: cryo.mana, anim: cryo.anims.currentAnim?.key }))
        h.on("damage-taken", (amount, attacker) => attacker === cryo && log.push({ at: now(), hit: Math.round(amount) }))
        let prev
        let frozen = false
        s.events.on("postupdate", () => {
            const w = cryo.control.warning
            if (w !== prev) log.push({ at: now(), warning: w ? { radius: w.radius, remaining: Math.round(w.remaining), point: w.points[0] } : null })
            prev = w
            if (h.frozen !== frozen) log.push({ at: now(), frozen: h.frozen })
            frozen = h.frozen
        })
        h.teleportTo(cryo.x + 120, cryo.y)
        s.view = undefined
        return before
    })
}

test("Criomante conjura a Nevasca pela barra de mana na Aventura", async (t) => {
    const [p] = await party(t, "cryomancer-solo", false, "Maximus")
    const before = await stage(p)
    t.diagnostic(JSON.stringify({ step: "antes do contato", ...before }))
    await p.waitForTimeout(3000)
    t.diagnostic(
        JSON.stringify(
            await p.evaluate(() => {
                const c = cryo.control
                return {
                    state: c.behavior.state,
                    band: c.group.band,
                    phase: c.encounter?.phase,
                    ready: c.ready,
                    canCast: c.canCast(),
                    mana: cryo.mana,
                    casting: cryo.casting,
                    attacking: cryo.attacking,
                    d: Math.round(Math.hypot(h.x - cryo.x, h.y - cryo.y)),
                    sceneState: s.state,
                    hero: [Math.round(h.x), Math.round(h.y)],
                    cryo: [Math.round(cryo.x), Math.round(cryo.y)],
                    log,
                }
            }),
        ),
    )
    await p.waitForFunction(() => !!cryo.control.warning, null, { timeout: 15000 })
    await p.waitForTimeout(400)
    await shot(p, "nevasca-aviso")
    await p.waitForFunction(() => h.frozen, null, { timeout: 15000 })
    await p.waitForTimeout(100)
    await shot(p, "nevasca-impacto")
    await p.waitForTimeout(12000)
    const result = await p.evaluate(() => ({ log, power: cryo.abilityPower, mana: cryo.mana, maxMana: cryo.maxMana, ability: cryo.abilityName }))
    t.diagnostic(JSON.stringify(result))
    if (dir) fs.writeFileSync(`${dir}/cryomancer-solo.json`, JSON.stringify({ seed: 42, theme: "frozen-cathedral", ...result }, null, 1))
    const casts = result.log.filter((e) => e.cast)
    const warnings = result.log.filter((e) => e.warning)
    assert.ok(casts.length >= 2, "at least two mana casts")
    assert.ok(casts.every((c) => c.mana === 0), "the bar is spent when the cast starts")
    assert.equal(warnings.length, casts.length)
    const gaps = casts.slice(1).map((c, i) => c.at - casts[i].at)
    t.diagnostic(JSON.stringify({ step: "intervalos", gaps }))
    // Each warning ends with a hit on the hero and a freeze in the same frame.
    const ends = result.log.filter((e) => e.warning === null)
    for (const end of ends) {
        assert.ok(result.log.some((e) => e.hit && e.at === end.at))
        assert.ok(result.log.some((e) => e.frozen === true && Math.abs(e.at - end.at) < 50))
    }
    assert.ok(ends.length >= 2)
})
