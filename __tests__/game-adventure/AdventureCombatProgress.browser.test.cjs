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
        members: s.playerTeam
            .getChildren()
            .map((u) => ({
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
