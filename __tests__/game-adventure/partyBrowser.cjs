const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, click, wait, shot } = require("./economyBrowser.cjs")
const fs = require("node:fs")
const dir = process.env.ADVENTURE_SHOTS
if (dir) fs.mkdirSync(dir, {recursive:true})
const setup = (p, action) =>
    p.evaluate(async (action) => {
        const { EventBus } = await import("/src/game/tools/EventBus.ts")
        EventBus.emit("party-preview", action)
    }, action)
const read = (p) =>
    p.evaluate(() => ({
        clock: s.combatClock.nowMs,
        formation: s.formation.view,
        actors: s.playerTeam
            .getChildren()
            .map((u) => ({
                id: u.id,
                x: u.x,
                y: u.y,
                attack: u.attackDamage,
                armor: u.armor,
                mana: u.mana,
                hp: u.health,
                ability: u.abilityName,
                target: u.target?.id,
                cast: u.casting,
            })),
        enemies: s.enemyTeam
            .getChildren()
            .filter((t) => t.visible)
            .map((t) => [t.id, t.health]),
    }))
async function talk(p) {
    await wait(p, () => s.geometry.interaction.near === s.formation.recruit)
    await p.keyboard.press("e")
    await p.getByRole("dialog", { name: "Recrutamento" }).waitFor({ timeout: 5000 })
}
async function traverse(a) {
    await setup(a, "corridor")
    await wait(a, () => s.geometry.interaction.near?.label === "Abrir porta")
    const key = await a.evaluate(() => {
        const r = s.geometry.interaction.near.bounds
        const dx = r.width === 64 ? 1 : 0,
            x = r.x + 32,
            y = r.y + 32,
            sign = Math.sign(dx ? x - h.x : y - h.y)
        window.crossed = (u) => (dx ? u.x - x : u.y - y) * sign > 46
        return dx ? (sign > 0 ? "d" : "a") : sign > 0 ? "s" : "w"
    })
    await a.keyboard.press("e")
    await a.waitForTimeout(500)
    await a.keyboard.down(key)
    await wait(a, () => crossed(h))
    await a.waitForTimeout(550)
    await a.keyboard.up(key)
    await wait(a, () => [...s.formation.npc.values()].some((n) => crossed(n.unit)))
}
async function observe(a) {
    await a.evaluate(() => {
        const unit = [...s.formation.npc.values()][0].unit
        window.trace = { id: unit.id, kit: unit.name, casts: [], hits: [], speed: [] }
        const original = unit.startCastingAbility
        unit.startCastingAbility = function () {
            const before = this.mana,
                required = this.maxMana
            original.call(this)
            if (before > this.mana) trace.casts.push({ before, required, after: this.mana, at: s.combatClock.nowMs, stage: this.castsCount })
        }
        for (const enemy of s.enemyTeam.getChildren()) {
            const take = enemy.takeDamage
            enemy.takeDamage = function (...args) {
                const before = this.health,
                    value = take.apply(this, args)
                if (args[1] === unit)
                    trace.hits.push({ id: this.id, before, after: this.health, value, source: args[5], at: s.combatClock.nowMs })
                return value
            }
        }
    })
}
for (const [kit, hero] of [["arthas"], ["vania", "laherce"], ["yue", "megumin"], ["grok", "coop"], ["shared", "coop"]])
    test(kit, async (t) => {
        const coop = hero === "coop",
            pages = await party(t, kit, coop, coop ? undefined : hero),
            [a, b] = pages
        const samples = []
        const save = async () => {
            samples.push(await Promise.all(pages.map(read)))
            if (dir) fs.writeFileSync(`${dir}/${kit}.json`, JSON.stringify(samples))
        }
        await setup(a, "gate")
        if (kit !== "shared") await setup(a, kit)
        await a.waitForTimeout(650)
        await save()
        await Promise.all(pages.map(talk))
        await shot(a, kit + "-offer")
        const offer = await a.evaluate(() => ec.formation.offer)
        assert.equal(offer, kit === "shared" ? "grok" : kit)
        if (b) await click(b, "Recusar")
        if (b) {
            await b.evaluate(() => {
                const send = s.session.send
                s.session.send = function (kind, ...args) {
                    if (kind !== "economy") return send.call(this, kind, ...args)
                    this.send = send
                    window.release = () => send.call(this, kind, ...args)
                }
            })
            await click(b, "Confirmar recusa")
        }
        await click(a, "Recrutar")
        if (b) await b.evaluate(() => window.release())
        await Promise.all(pages.map((p) => wait(p, () => !ec.panel)))
        assert.equal(await a.evaluate(() => s.formation.npc.size), 1)
        await a.waitForTimeout(500)
        await save()
        await shot(a, kit + "-hud")
        if (b) {
            assert.deepEqual(
                samples[1][0].formation.rows.map((r) => r.id),
                samples[1][1].formation.rows.map((r) => r.id),
            )
            assert.deepEqual(
                samples[1][0].formation.traits
                    .filter((t) => t.stage)
                    .map((t) => t.name)
                    .sort(),
                kit === "shared" ? ["Attacker"] : ["Attacker", "Colossi"],
            )
        }
        if (kit === "arthas") {
            await setup(a, "fill")
            await setup(a, "arthas")
            await talk(a)
            assert.ok(await a.getByRole("button", { name: "Recrutar", exact: true }).isDisabled())
            await click(a, /vania ·/i)
            await click(a, "Cancelar")
            await click(a, /grok ·/i)
            await shot(a, "replacement")
            await click(a, /Confirmar troca/)
            await wait(a, () => !ec.panel)
            await save()
            await setup(a, "clear")
            await setup(a, "arthas")
            await talk(a)
            await click(a, "Recusar")
            await click(a, "Confirmar recusa")
            await wait(a, () => !ec.panel)
            assert.equal(await a.evaluate(() => s.formation.npc.size), 0)
            await setup(a, "+arthas")
        }
        if (b) {
            await b.keyboard.down("a")
            await a.waitForTimeout(1100)
            await b.keyboard.up("a")
            await save()
            await b.evaluate(() => s.session.net.links.get("host").channels.get("state").close())
            await wait(a, () => !s.session.lobby.members[1].online)
            await wait(b, () => !s.session.deadline && ec.full && !ec.panel)
            await save()
            assert.deepEqual(
                await b.evaluate(() => ec.formation.members.map((m) => m.serial)),
                await a.evaluate(() => ec.formation.members.map((m) => m.serial)),
            )
        }
        await observe(a)
        await setup(a, "fight")
        for (let i = 0; i < 30; i++) {
            await a.waitForTimeout(380)
            await save()
            if (i === 5) await shot(a, kit + "-action")
            if (
                ["arthas", "yue", "vania"].includes(kit) &&
                (await a.evaluate(() => trace.casts.length < 3 && !s.enemyTeam.getChildren().some((t) => t.active && t.visible)))
            )
                await setup(a, "fight")
            await a.evaluate(() => {
                const u = [...s.formation.npc.values()][0].unit
                trace.speed.push([u.health, u.attackSpeed])
            })
        }
        const trace = await a.evaluate(() => window.trace)
        if (dir) fs.writeFileSync(`${dir}/${kit}-events.json`, JSON.stringify(trace))
        assert.ok(trace.hits.some((hit) => hit.after < hit.before))
        for (const c of trace.casts) {
            assert.equal(c.before, c.required)
            assert.equal(c.after, 0)
        }
        if (kit === "yue") {
            assert.ok(trace.casts.length >= 2)
            assert.ok(trace.hits.some((h) => h.source === "Fire Ray"))
            assert.ok(trace.hits.some((h) => h.source === "Incendiary"))
        }
        if (kit === "vania") assert.ok(trace.hits.some((h) => h.source === "Silver Bolt"))
        if (kit === "arthas") assert.ok(trace.hits.some((h) => h.source === "Frost Strike"))
        await shot(a, kit + "-combat")
        if (b) await traverse(a)
        t.passed = true
    })
test("travessia", async (t) => {
    const [a] = await party(t, "travessia")
    await setup(a, "fill")
    await wait(a, () => s.formation.view.rows.length === 6)
    await traverse(a)
    await shot(a, "corridor")
    const measurements = await a.evaluate(() => ({
        alive: s.playerTeam.countActive(),
        clock: s.combatClock.nowMs,
        frames: s.game.loop.actualFps,
        positions: s.playerTeam.getChildren().map((u) => [u.id, u.x, u.y]),
    }))
    if (dir) fs.writeFileSync(`${dir}/corridor.json`, JSON.stringify(measurements))
    await a.evaluate(() => h.takeDamage(h.health + h.shield + 1, s.enemyTeam.getChildren()[0], "true"))
    await wait(a, () => s.encounter.phase === "defeat" && s.playerTeam.countActive() > 0)
    await shot(a, "defeat")
    t.passed = true
})
