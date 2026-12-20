const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, shot } = require("./economyBrowser.cjs")
process.env.A08_PREVIEW = "1"
test("A08: troca rápida, equipamento, movimento e combate com os 14 heróis", async (t) => {
    const [p] = await party(t, "solo")
    const names = "mordred lizwan grok arthas frank dracula rukia ymir lalatina fandral ragnaros clover iago edno".split(" ")
    const failures = []
    for (const name of names) {
        await p.evaluate(async (name) => {
            window.bus = (await import("/src/game/tools/EventBus.ts")).EventBus
            bus.emit("a08-hero", name)
        }, name)
        await p.waitForFunction((n) => window.h?.name === n && s.view && s.combatClock.nowMs > 0, name)
        await p.evaluate(require("./a08Impacts.cjs"))
        await p.evaluate(() => {
            window.count = { casts: 0, hits: 0 }
            if (h.name === "ymir")
                h.on("gain-shield", () => {
                    count.shielded = h.shield > 0
                })
            if (h.name === "mordred") {
                // A critical Shadow Step can otherwise kill the only nearby target before the basic attack.
                const enemy = s.enemyTeam.getChildren().find((u) => u.active)
                enemy.health = enemy.maxHealth = Math.max(enemy.maxHealth, 10000)
            }
            if (h.name === "iago") armTempest(h)
            if (h.name === "frank")
                h.on("healed", (value, healer) => {
                    if (healer === h && value > 0) count.healed = true
                })
            h.on("cast", () => count.casts++)
            h.on("afterAttack", () => count.hits++)
            bus.emit("party-preview", "fight")
            // Frost Strike can kill this skeleton before the first basic impact.
            if (h.name === "arthas") h.once("afterAttack", () => bus.emit("party-preview", "resource"))
            else bus.emit("party-preview", "resource")
        })
        await p
            .waitForFunction(
                () => Math.abs(s.view.x + s.view.width / 2 - h.x) < 35 && Math.abs(s.view.y + s.view.height / 2 - h.y) < 35,
                null,
                { timeout: 2200 },
            )
            .catch(() => {})
        async function aim() {
            const point = await p.evaluate(() => {
                const t = s.enemyTeam
                    .getChildren()
                    .filter((u) => u.active)
                    .sort((a, b) => Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y))[0]
                const r = s.game.canvas.getBoundingClientRect()
                return [r.x + (r.width * (t.x - s.view.x)) / s.view.width, r.y + (r.height * (t.y - s.view.y)) / s.view.height]
            })
            await p.mouse.move(...point)
        }
        await aim()
        if (name === "iago") {
            // Strafe in short alternating steps to stay in melee range through the impact frame.
            for (let i = 0; i < 30 && !(await p.evaluate(() => !!window.tempest)); i++) {
                await p.keyboard.press(i % 2 ? "d" : "a", { delay: 80 })
                await aim()
            }
            await require("./a08Tempest.cjs")(p)
        }
        await p.waitForTimeout(400)
        await shot(p, "solo-" + name)
        await aim()
        if (["frank", "arthas", "fandral", "clover", "lalatina", "ragnaros", "mordred"].includes(name)) {
            await p
                .waitForFunction(() => impacts.some((i) => i.id === h.id && i.source === h.abilityName), null, { timeout: 9000 })
                .catch(() => failures.push(name + ": dano da habilidade"))
        }
        await p.waitForFunction(() => count.hits && (!h.baseMaxMana || count.casts), null, { timeout: 4200 }).catch(() => {})
        if (name === "ymir") {
            await p.waitForFunction(() =>
                states.some(({ victim, effect, frozen }) => frozen && victim.active && !victim.frozen && !victim.statusEffects.has(effect)),
            )
        }
        await p.keyboard.down("a")
        await p.waitForTimeout(220)
        await p.keyboard.up("a")
        const result = await p.evaluate(() => ({ name: h.name, ...count, mana: h.mana, health: h.health }))
        t.diagnostic(JSON.stringify(result))
        const checks = await p.evaluate(() => {
            const own = impacts.filter((i) => i.id === h.id)
            const near = (key, point) => visuals.some((v) => v.key === key && Math.hypot(v.x - point.x, v.y - point.y) < 2)
            if (h.name === "lizwan")
                return (
                    states.some((e) => e.effect.damageType === "poison" && near("poison_attack", e)) &&
                    own.some((i) => i.source === "Veneno Catalisador" && near("poison", i))
                )
            if (h.name === "rukia") return own.some((i) => i.source === h.abilityName && i.type === "cold")
            if (h.name === "dracula") return own.some((i) => i.type === "dark")
            if (h.name === "grok") return own.length && h.attackSpeed > h.bonusAttackSpeed && h.speed > h.bonusSpeed
            if (h.name === "frank") return count.healed
            if (h.name === "ymir") return own.length && count.shielded && visuals.some((v) => v.key === "fx-freezing-nova")
            if (h.name === "edno") return own.length && visuals.some((v) => v.key === "fx-edno-spectral-shield")
            return own.length > 0
        })
        if (!checks) failures.push(name + ": efeito no alvo")
        if (!result.hits || (!result.casts && !["frank", "grok", "iago"].includes(name))) failures.push(name)
        await p.getByRole("button", { name: "Equipamentos", exact: true }).click()
        await p.waitForFunction(() => h.items.size > 0)
    }
    assert.deepEqual(failures, [])
})
