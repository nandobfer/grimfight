const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const { party, click, wait } = require("./economyBrowser.cjs")
const dir = process.env.ADVENTURE_SHOTS

async function equip(p, names) {
    await click(p, "Open debug menu")
    for (const [index, name] of names.entries()) {
        await p.getByRole("combobox").fill(name)
        await p.getByRole("option").first().click()
        await click(p, "spawn")
        await wait(p, (n) => ec.wallet.inventory.length === n, index + 1)
    }
    await p.keyboard.press("Escape")
    await wait(p, () => !ec.panel)
    await p.keyboard.press("i")
    for (const [index, name] of names.entries()) {
        await p
            .getByRole("dialog")
            .getByRole("button", { name: new RegExp(name, "i") })
            .first()
            .click()
        await click(p, "Equipar")
        await wait(p, (n) => ec.wallet.equipped.length === n, index + 1)
    }
}
async function record(p, name) {
    const snapshot = await p.evaluate(() => ({
        now: s.combatClock.nowMs,
        stats: ec.stats,
        hits: ec.hits,
        members: s.playerTeam.getChildren().map((u) => ({
            id: u.id,
            hp: u.health,
            scale: u.scale,
            deadline: u.adventureCombat.deadline,
            generation: u.adventureCombat.generation,
            damage: u.attackDamage,
            ap: u.abilityPower,
            speed: u.attackSpeed,
        })),
    }))
    if (dir) {
        fs.writeFileSync(`${dir}/${name}.json`, JSON.stringify(snapshot, null, 2) + "\n")
        await p.screenshot({ path: `${dir}/${name}.png` })
    }
    return snapshot
}
test("Laherce: ataque real, dano, expiração de Kraken e Guinsoo", async (t) => {
    const [p] = await party(t, "ataques", false, "Laherce")
    await equip(p, ["Kraken", "Guinsoo"])
    const base = await record(p, "base")
    await p.keyboard.press("Escape")
    await p.evaluate(() => {
        window.enemy = s.enemyTeam.getChildren().find((u) => u.active && u.control.spawn)
        window.home = { x: h.x, y: h.y }
        h.teleportTo(enemy.x - 50, enemy.y)
        s.view = undefined
    })
    await wait(p, () => enemy.visible)
    const [x, y] = await p.evaluate(() => [enemy.x - h.x, enemy.y - h.y])
    await p.mouse.move(683 + x, 384 + y)
    await wait(
        p,
        (base) => enemy.health < enemy.maxHealth && ec.stats.attackDamage > base.attackDamage && ec.stats.attackSpeed > base.attackSpeed,
        base.stats,
    )
    await p.keyboard.press("i")
    await wait(p, () => ec.panel === "bag")
    await record(p, "ataque")
    await p.evaluate(() => h.teleportTo(home.x, home.y))
    await wait(p, () => !h.adventureCombat.fighting && Object.values(ec.hits).every((n) => !n))
    assert.deepEqual((await record(p, "expirado")).stats, base.stats)
})
const expeditionTimeout = 60000
async function expedition(t, name, hero) {
    const previous = process.env.EXPEDITION_PREVIEW
    process.env.EXPEDITION_PREVIEW = "1"
    t.after(() => {
        if (previous === undefined) delete process.env.EXPEDITION_PREVIEW
        else process.env.EXPEDITION_PREVIEW = previous
    })
    const [p] = await party(t, name, false, hero)
    p.setDefaultTimeout(expeditionTimeout)
    return p
}

test("Continuidade: troca de alvo, reentrada e Rei Esqueleto", async (t) => {
    const p = await expedition(t, "continuidade", "Laherce")
    await equip(p, ["Kraken", "Guinsoo"])
    const base = await p.evaluate(() => {
        window.home = { x: h.x, y: h.y }
        window.impacts = []
        // Depois de todos os listeners de afterAttack, inclusive os rearmados pelo reset.
        window.observe = (target) =>
            queueMicrotask(() => {
                const state = h.adventureCombat
                impacts.push({
                    now: s.combatClock.nowMs,
                    generation: state.generation,
                    deadline: state.deadline,
                    target: target.id,
                    hp: target.health,
                    max: target.maxHealth,
                    hits: ec.wallet.equipped.map(({ id }) => [...h.items].find((i) => i.id === id).expedition.hits),
                    ad: h.attackDamage,
                    speed: h.attackSpeed,
                })
            })
        h.on("afterAttack", observe)
        return ec.stats
    })
    t.after(async () => {
        if (!p.isClosed()) await p.evaluate(() => h.off("afterAttack", observe))
    })
    const samples = []
    async function sample(stage) {
        const handle = await wait(
            p,
            () =>
                ec.stats.attackDamage === h.attackDamage &&
                ec.stats.attackSpeed === h.attackSpeed && {
                    now: s.combatClock.nowMs,
                    generation: h.adventureCombat.generation,
                    deadline: h.adventureCombat.deadline,
                    ad: ec.stats.attackDamage,
                    speed: ec.stats.attackSpeed,
                    hits: ec.wallet.equipped.map((i) => ec.hits[i.id]),
                    impacts: impacts.splice(0),
                },
        )
        const row = await handle.jsonValue()
        await handle.dispose()
        samples.push({ stage, ...row })
        t.diagnostic(JSON.stringify(samples.at(-1)))
        return row
    }
    async function strike(stage) {
        await p.evaluate(() => {
            const next = s.enemyTeam.getChildren().find((u) => u.active && u.control.spawn && u.health === u.maxHealth)
            if (!window.enemy) {
                h.teleportTo(next.x - 50, next.y)
                window.mark = { x: next.x, y: next.y }
            } else {
                // Trocar apenas o alvo na mesma linha de tiro, sem depender da rota da patrulha.
                if (enemy.active) enemy.teleportTo(next.x, next.y)
                next.teleportTo(mark.x, mark.y)
            }
            window.enemy = next
            s.view = undefined
        })
        await p.keyboard.press("Escape")
        await wait(p, () => !ec.panel && enemy.visible)
        await aimUntilHit(0, "explore")
        await p.keyboard.press("i")
        await wait(p, () => ec.panel === "bag")
        return sample(stage)
    }
    const first = await strike("primeiro")
    const second = await strike("troca")
    assert.notEqual(first.impacts.at(-1).target, second.impacts[0].target)
    assert.ok(second.impacts[0].now < first.deadline)
    assert.equal(second.generation, first.generation)
    assert.ok(second.ad > first.ad && second.speed > first.speed)
    await p.evaluate(() => h.teleportTo(home.x, home.y))
    await wait(p, () => !h.adventureCombat.fighting)
    const expired = await sample("expiração")
    assert.equal(expired.ad, base.attackDamage)
    assert.equal(expired.speed, base.attackSpeed)
    assert.deepEqual(expired.hits, [0, 0])
    await p.keyboard.press("Escape")
    await click(p, /Antessala/i)
    await click(p, /Grupo completo/i)
    await wait(p, () => s.formation.npc.size === 5)
    await wait(p, () => !h.adventureCombat.fighting)
    await wait(p, () => s.geometry.interaction.near?.bounds.gate)
    await p.keyboard.press("e")
    await click(p, /^Enfrentar$/i)
    await wait(p, () => s.expedition.flow.phase === "battle")
    await p.evaluate(() => {
        window.enemy = s.expedition.king
        h.teleportTo(enemy.x - 175, enemy.y)
        s.view = undefined
    })
    async function aimUntilHit(since, expected = "battle") {
        await wait(p, () => !!s.view)
        const limit = Date.now() + expeditionTimeout
        let offset = 0
        while (Date.now() < limit) {
            const { x, y, hit, phase } = await p.evaluate((since) => {
                const v = s.view,
                    r = s.game.canvas.getBoundingClientRect()
                return {
                    x: r.x + ((enemy.x - v.x) * r.width) / v.width,
                    y: r.y + ((enemy.y - v.y) * r.height) / v.height,
                    phase: s.expedition.flow.phase,
                    // Outro monstro pode interceptar a flecha; a troca é conferida pelo ID realmente atingido.
                    hit: impacts.some((i) => (enemy !== s.expedition.king || i.target === enemy.id) && i.hp < i.max && i.now > since),
                }
            }, since)
            if (hit) return
            assert.equal(phase, expected)
            offset = 1 - offset
            await p.mouse.move(x + offset, y)
            await p.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)))
        }
        assert.fail("Sem novo impacto: " + JSON.stringify(await p.evaluate(() => [enemy.id, impacts])))
    }
    await aimUntilHit(0)
    const start = await sample("reentrada-chefe")
    assert.equal(start.generation, first.generation + 1)
    assert.deepEqual(start.impacts[0].hits, [1, 1])
    await aimUntilHit(start.now + 5000)
    await p.keyboard.press("i")
    await wait(p, () => ec.panel === "bag")
    const end = await sample("chefe-contínuo")
    assert.equal(end.generation, start.generation)
    assert.ok(end.ad > start.ad && end.speed > start.speed)
    assert.ok(end.impacts.at(-1).hp < start.impacts.at(-1).hp)
    for (const [a, b] of [
        [first, second],
        [start, end],
    ]) {
        let previous = a
        for (const hit of b.impacts) {
            assert.equal(hit.generation, a.generation)
            assert.ok(hit.now < previous.deadline)
            assert.deepEqual(
                hit.hits,
                previous.hits.map((n) => n + 1),
            )
            previous = hit
        }
        assert.deepEqual(b.hits, previous.hits)
    }
    if (process.env.CONTINUITY_REPORT) fs.writeFileSync(process.env.CONTINUITY_REPORT, JSON.stringify(samples, null, 2) + "\n")
})

test("Sterak do checkpoint: dano, recálculo, reentrada, retomada e descida", async (t) => {
    const p = await expedition(t, "sterak", "Laherce")
    await equip(p, ["Sterak"])
    const id = await p.evaluate(() => ec.wallet.equipped[0].id)
    await p.keyboard.press("Escape")
    const descend = async (floor) => {
        await click(p, String(floor))
        await wait(p, (n) => s.floor === n && !s.loading && s.combatClock.nowMs > 0, floor)
    }
    const spent = () => p.evaluate(() => s.economy.roster.saved.spent ?? [])
    const damage = async (available) => {
        const result = await p.evaluate(async () => {
            const { STERAK_THRESHOLD } = await import("/src/game/systems/Items/completed/Sterak.ts")
            const source = s.enemyTeam.getChildren().find((u) => u.active && u.control.spawn)
            const copy = [...h.items].find((i) => i.key === "sterak")
            h.health = h.maxHealth
            h.shield = 0
            h.takeDamage(h.maxHealth * (1 - STERAK_THRESHOLD / 2), source, "true")
            return {
                id: copy.id,
                crossed: h.health > 0 && h.health < h.maxHealth * STERAK_THRESHOLD,
                shield: h.shield,
                active: h.adventureCombat.fighting,
            }
        })
        assert.equal(result.id, id)
        assert.ok(result.crossed && result.active)
        assert.equal(result.shield > 0, available)
    }
    await descend(5)
    await damage(true)
    assert.deepEqual(await spent(), [id])
    await p.evaluate(() => s.economy.gear.rebuild(h))
    await damage(false)
    await wait(p, () => !h.adventureCombat.fighting)
    await damage(false)
    await p.reload({ waitUntil: "domcontentloaded" })
    await p.evaluate(async () => {
        const { EventBus } = await import("/src/game/tools/EventBus.ts")
        EventBus.on("game-ready", (scene) => {
            window.s = scene
            window.h = scene.hero
        })
    })
    await click(p, "Jogar")
    await click(p, "Aventura")
    await click(p, /Continuar sozinho/i)
    await wait(p, () => window.s?.floor === 5 && !s.loading && s.combatClock.nowMs > 0)
    assert.deepEqual(await spent(), [id])
    await damage(false)
    await descend(10)
    assert.deepEqual(await spent(), [])
    await damage(true)
    assert.deepEqual(await spent(), [id])
})

test("WebRTC: mochilas independentes, Titan replicado, Cajado e reconexão", async (t) => {
    const [p, q] = await party(t, "grupo", true, "Maximus")
    await equip(p, ["Titan"])
    await equip(q, ["Archangel"])
    const base = await record(p, "antes")
    const ap = await q.evaluate(() => ec.stats.abilityPower)
    await p.evaluate(() => {
        const enemy = s.enemyTeam.getChildren().find((u) => u.active && u.control.spawn)
        const initial = h.scale
        for (let i = 0; i < 100 && h.scale === initial; i++) h.takeDamage(1, enemy, "normal")
        s.party[1].unit.takeDamage(1, enemy, "normal", false, false)
    })
    await wait(q, (scale) => s.party[0].unit.scale > scale, base.members[0].scale)
    await wait(p, (base) => h.health < base.hp && h.scale > base.scale && ec.stats.attackDamage > base.damage, base.members[0])
    await record(p, "titan")
    await wait(q, (ap) => ec.stats.abilityPower > ap, ap)
    if (dir) await q.screenshot({ path: `${dir}/cajado.png` })
    await q.evaluate(() => s.session.net.links.get("host").channels.get("state").close())
    await wait(p, () => !s.session.lobby.members[1].online)
    await wait(q, () => !s.session.deadline && ec.full && !ec.panel)
    await wait(p, () => !h.adventureCombat.fighting && !Object.values(ec.hits).some(Boolean))
    await wait(q, ({ scale, ap }) => s.party[0].unit.scale === scale && ec.stats.abilityPower === ap, { scale: base.members[0].scale, ap })
    assert.deepEqual((await record(p, "reconectado")).stats, base.stats)
    assert.deepEqual(await q.evaluate(() => ec.wallet.equipped.map((i) => i.key)), ["archangelstaff"])
})
