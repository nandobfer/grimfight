const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, click, wait, shot } = require("./economyBrowser.cjs")
const fs = require("node:fs")
const dir = process.env.ADVENTURE_SHOTS
const metrics = process.env.PARTY_METRICS || dir
if (metrics) fs.mkdirSync(metrics, { recursive: true })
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
    await require('./inventoryCanvas.cjs').zone(p,'Recrutamento').waitFor()
}
async function traverse(a, kit = "travessia", guest) {
    if (guest) {
        await setup(a, "gate")
        await setup(a, "restore")
        await talk(guest)
        await click(guest, "Recrutar")
        await wait(a, () => s.formation.npc.size === 2)
    }
    await setup(a, "corridor")
    await wait(a, () => s.geometry.interaction.near?.label === "Abrir porta")
    const key = await a.evaluate(() => {
        const r = s.geometry.interaction.near.bounds
        const dx = r.width < r.height ? 1 : 0,
            x = r.x + r.width / 2,
            y = r.y + r.height / 2,
            sign = Math.sign(dx ? x - h.x : y - h.y)
        window.progress = (u) => (dx ? u.x - x : u.y - y) * sign
        const followers = [...s.formation.npc.values()].filter(n => n.unit.active).map(n => [n.unit.id, n.owner])
        window.arrivals = () => followers.map(([id, owner]) => {
            const n = [...s.formation.npc.values()].find(n => n.unit.id === id)
            const leader = s.formation.humans.find(p => p.encounter.playerId === owner)?.unit
            return { id, owner, alive: n?.unit.active, leader: n?.ai.leader?.id, expected: leader?.id,
                beyond: n && progress(n.unit), gap: n && leader && Math.hypot(n.unit.x-leader.x,n.unit.y-leader.y) }
        })
        if (!followers.length || arrivals().some(n => n.beyond >= 0 || !n.expected)) throw Error("Formação inicial inválida")
        return dx ? (sign > 0 ? "d" : "a") : sign > 0 ? "s" : "w"
    })
    await a.keyboard.press("e")
    await a.waitForTimeout(500)
    await a.keyboard.down(key)
    try {
        await wait(a, () => progress(h) > 160)
    } finally { await a.keyboard.up(key) }
    let split
    try {
        if (guest) {
            await wait(a, () => arrivals().every(n => n.alive && n.leader === n.expected && n.gap <= 128 && (n.owner === 'host' ? n.beyond > 46 : n.beyond < 0)))
            split = await a.evaluate(() => arrivals())
            assert.equal(new Set(split.map(n => n.leader)).size, 2)
            await guest.keyboard.down(key)
            try { await wait(a, () => progress(s.formation.humans[1].unit) > 150) }
            finally { await guest.keyboard.up(key) }
        }
        await a.waitForFunction(() => arrivals().every(n => n.alive && n.leader === n.expected && n.beyond > 46 && n.gap <= 128), null, {timeout:15000})
    } finally {
        const report = await a.evaluate(() => ({ followers: arrivals(), humans: s.formation.humans.map(p => progress(p.unit)) }))
        console.info(JSON.stringify(report))
        if (metrics) fs.writeFileSync(`${metrics}/${kit}-arrival.json`, JSON.stringify({split, ...report}))
        if (kit === "travessia") assert.equal(report.followers.length, 5)
        else if (!guest) assert.ok(report.humans[1] < 0 && report.humans[0] > 160)
    }
}
async function observe(a) {
    await a.evaluate(() => {
        const unit = [...s.formation.npc.values()][0].unit
        window.trace = { run: crypto.randomUUID(), id: unit.id, kit: unit.name, casts: [], hits: [], speed: [] }
        const visuals = new WeakMap()
        let sequence = 0, bolt, primary, ray, burn
        const identify = o => {
            if (!visuals.has(o)) visuals.set(o, ++sequence)
            return visuals.get(o)
        }
        if (unit.name === 'vania') {
            const arm = unit.makeSilverBolt
            unit.makeSilverBolt = function (arrow) {
                arm.call(this, arrow)
                const aim = this.target, impact = arrow.onHit
                arrow.onHit = victim => {
                    bolt = { aim, arrow }
                    try { impact(victim) } finally { bolt = undefined }
                }
            }
        }
        if (unit.name === 'yue') {
            const draw = unit.drawFireRay
            unit.drawFireRay = function (target, done) {
                draw.call(this, target, () => {
                    ray = target
                    try { done() } finally { ray = undefined }
                })
            }
        }
        const original = unit.startCastingAbility
        unit.startCastingAbility = function () {
            const before = this.mana,
                required = this.maxMana
            const aim = this.target
            original.call(this)
            if (before > this.mana && unit.name === 'arthas' && this.castsCount === 1) {
                // The delayed second cut can retarget. Keep only the opening blade and its original aim.
                const blade = s.children.list.find(o => o.active && o.caster === unit && o.target === aim)
                primary = { aim, blade }
            }
            if (before > this.mana && unit.name === 'yue') {
                const target = this.target
                for (const dot of target?.statusEffects ?? []) {
                    if (dot.user !== unit || dot.abilityName !== 'Incendiary' || Object.hasOwn(dot, 'tick')) continue
                    const pulse = dot.tick
                    dot.tick = function () {
                        burn = target
                        try { pulse.call(this) } finally { burn = undefined }
                    }
                }
            }
            if (before > this.mana) trace.casts.push({ before, required, after: this.mana, at: s.combatClock.nowMs, stage: this.castsCount })
        }
        for (const enemy of s.enemyTeam.getChildren()) {
            const take = enemy.takeDamage
            enemy.takeDamage = function (...args) {
                if (args[1] !== unit) return take.apply(this, args)
                const before = this.health, source = args[5], x = this.x, y = this.y
                const opening = primary?.blade?.active && s.children.list.every(o => o === primary.blade || o.caster !== unit)
                const aim = { 'Silver Bolt': bolt?.aim, 'Fire Ray': ray, Incendiary: burn, 'Frost Strike': opening ? primary.aim : undefined }[source]
                const prior = new Set(s.children.list.filter(o => o.visible))
                const value = take.apply(this, args)
                const added = s.children.list.filter(o => o.visible && o.active && !prior.has(o))
                const text = added.find(o => o.front?.text === String(Math.round(value)) && Math.abs(o.x-x)<=2 && o.y===y-54)
                const fx = bolt?.arrow ?? added.find(o => o.texture?.key === (source === 'Frost Strike' ? 'fx-coldhit' : 'fx-firehit') && o.x===x && o.y===y)
                const contact = bolt ? fx.active && fx.visible && fx.texture.key === 'fx-silver-bolt' && s.physics.world.intersects(fx.body, this.body) : !!fx
                trace.hits.push({ id: this.id, aim: aim?.id, before, after: this.health, value, source, at: s.combatClock.nowMs,
                    x,y, text: text && [text.front.text, text.x, text.y], fx: contact && [identify(fx), fx.texture.key, fx.x, fx.y] })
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
            await require('./inventoryCanvas.cjs').zone(b,'confirm').click()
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
            assert.ok(await a.evaluate(()=>!s.adventureHud.zones.find(z=>z.name==='Recrutar').tap))
            const pick=async name=>require('./inventoryCanvas.cjs').zone(a,'replace:'+await a.evaluate(name=>s.formation.view.rows.find(r=>r.name===name).id,name)).click()
            await pick('vania')
            await click(a, "Cancelar")
            await pick('grok')
            await shot(a, "replacement")
            await require('./inventoryCanvas.cjs').zone(a,'confirm').click()
            await wait(a, () => !ec.panel)
            await save()
            await setup(a, "clear")
            await setup(a, "arthas")
            await talk(a)
            await click(a, "Recusar")
            await require('./inventoryCanvas.cjs').zone(a,'confirm').click()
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
        if (metrics) fs.writeFileSync(`${metrics}/${kit}-events.json`, JSON.stringify(trace))
        assert.ok(trace.hits.some((hit) => hit.after < hit.before))
        for (const c of trace.casts) {
            assert.equal(c.before, c.required)
            assert.equal(c.after, 0)
        }
        const seen = new Set()
        for (const source of {yue:['Fire Ray','Incendiary'],vania:['Silver Bolt'],arthas:['Frost Strike']}[kit] ?? []) {
            // Frost Strike can also hit neighbours and later selects random pillars. Check the aimed opening strike.
            const hits = trace.hits.filter(h => h.source === source && (kit !== 'arthas' || h.aim === h.id))
            assert.ok(hits.length >= (kit === 'yue' ? 2 : 1), JSON.stringify(trace))
            for (const hit of hits) {
                assert.equal(hit.id, hit.aim, JSON.stringify(hit))
                assert.ok(hit.before > hit.after && hit.value > 0 && hit.text && hit.fx, JSON.stringify(hit))
                assert.ok(!seen.has(hit.fx[0]))
                seen.add(hit.fx[0])
            }
        }
        if (kit === 'yue') assert.ok(trace.casts.length >= 2)
        await shot(a, kit + "-combat")
        if (b) await traverse(a, kit, kit === 'shared' ? b : undefined)
        t.passed = true
    })
test("retorno ao líder após uma curva", async (t) => {
    const [a] = await party(t, "retorno")
    await setup(a, "+arthas")
    const start = await a.evaluate(async () => {
        const { tile, world } = await import("/src/game/systems/Adventure/Dungeon/DungeonGenerator.ts")
        const { bodyExtentsOf } = await import("/src/game/systems/Movement/ArenaBounds.ts")
        const [[serial, { unit, ai }]] = s.formation.npc
        // Seed 42: east and south arms of the entrance, both before the closed doors.
        const from = world({ x: 13, y: 30 }), to = world({ x: 7, y: 35 })
        const body = bodyExtentsOf(unit)
        if (s.nav.clear(from, to, body) || !s.nav.route(from, to, body).reached) throw Error("Rota com curva indisponível")
        h.teleportTo(to.x, to.y)
        unit.teleportTo(from.x, from.y)
        window.returnSample = () => {
            if (s.formation.npc.get(serial)?.unit !== unit || !unit.active || ai.leader !== h || h.x !== to.x || h.y !== to.y)
                throw Error("Companheiro ou líder mudou durante o retorno")
            return { id: unit.id, leader: h.id, at: s.combatClock.nowMs, x: unit.x, y: unit.y,
                gap: Math.hypot(unit.x - h.x, unit.y - h.y), state: ai.state }
        }
        return { from, to, radius: 2 * tile }
    })
    const entry = await (await a.waitForFunction(() => {
        const sample = returnSample()
        if (sample.state !== "Retornando") return false
        const { x, y } = [...s.formation.npc.values()][0].ai.waypoint
        return { ...sample, waypoint: { x, y } }
    }, null, { timeout: 3000 })).jsonValue()
    assert.ok(Math.hypot(entry.waypoint.x - start.to.x, entry.waypoint.y - start.to.y) > start.radius)
    const arrival = await (await a.waitForFunction(radius => {
        const sample = returnSample()
        return sample.state === "Acompanhando" && sample.gap <= radius && sample
    }, start.radius, { timeout: 12000 })).jsonValue()
    assert.equal(arrival.id, entry.id)
    assert.ok(arrival.at > entry.at && arrival.gap < entry.gap)
    const report = JSON.stringify({ ...start, entry, arrival })
    t.diagnostic(report)
    if (metrics) fs.writeFileSync(`${metrics}/retorno.json`, report)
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
