const { test } = require("node:test")
const assert = require("node:assert/strict")
const { writeFile } = require("node:fs/promises")
const { party, click, wait } = require("./economyBrowser.cjs")

test("Ionic Spark reage a Slam com dano, número e impacto no conjurador", async (t) => {
    const [p] = await party(t, "ionic-spark")
    await p.evaluate(require("./positionFoes.cjs"))
    await p.evaluate(async () => {
        const { CharacterRegistry } = await import("/src/game/creature/CharacterRegistry.ts")
        const { LightningHit } = await import("/src/game/fx/LightningHit.ts")
        const caster = foes[0]
        for (const enemy of foes) if (enemy !== caster) enemy.frozen = true
        caster.moveLocked = caster.attackLocked = caster.manaLocked = true
        // A second target lets Slam succeed even when the item holder is behind the door.
        const ally = CharacterRegistry.create("maximus", s, "spark-target")
        s.playerTeam.addCombatant(ally)
        ally.levelUpTo(h.level)
        const door = s.geometry.doors.find(d => !d.bounds.gate && d.bounds.width === s.arena.grid.cellW)
        const { x, y, width, height } = door.bounds
        const cy = y + height * 0.75
        s.spawn(ally, x - 84, cy)
        ally.setVisible(true)
        ally.moveLocked = ally.attackLocked = ally.manaLocked = true
        caster.teleportTo(x - width / 2, cy)
        caster.control.hero = ally
        h.teleportTo(x + width + 24, cy)
        s.economy.authority.players.get("local").inventory.push({ id: "fixture-spark", key: "ionicspark" })
        s.economy.broadcast()

        const casts = [], effects = new Set()
        window.spark = { caster, ally, door, casts, run: crypto.randomUUID() }
        const start = caster.startCastingAbility
        caster.startCastingAbility = function () {
            const before = new Set(s.children.list.filter(o => o.visible))
            const hp = this.health, targetHp = ally.health, mana = this.mana
            let published = false
            const observe = () => { published = true }
            this.once("cast", observe)
            start.call(this)
            this.off("cast", observe)
            if (!published) return
            const fresh = s.children.list.filter(o => !before.has(o) && o.visible && o.alpha > 0)
            const hits = fresh.filter(o => o instanceof LightningHit)
            const numbers = fresh.filter(o => o.front && Math.abs(o.x - this.x) <= 2 && o.y < this.y)
            const sample = {
                time: s.combatClock.nowMs, mana, max: this.maxMana, manaAfter: this.mana,
                fighting: s.state === "fighting" && this.target === ally && ally.active,
                clear: h.control.clearLine(h, this), targetLoss: targetHp - ally.health, loss: hp - this.health,
                numbers: numbers.map(o => Number(o.front.text)), hits: hits.length,
                onCaster: hits.length === 1 && hits.every(o => !effects.has(o) && o.x === this.x && o.y === this.y && o.anims.isPlaying),
            }
            hits.forEach(o => effects.add(o))
            s.game.events.once("postrender", () => {
                sample.rendered = hits.length === 1 && [this, ...numbers, ...hits].every(o => s.camera.renderList.includes(o))
                casts.push(sample)
            })
        }
    })
    const toggle = async equip => {
        await p.keyboard.press("i")
        await click(p, "Ionic Spark")
        await click(p, equip ? "Equipar" : "Remover")
        await wait(p, n => ec.wallet.equipped.length === n, Number(equip))
        await p.keyboard.press("Escape")
        await wait(p, () => !ec.panel)
    }
    await toggle(true)
    await wait(p, () => spark.caster.target === spark.ally)
    const start = await p.evaluate(() => {
        spark.caster.manaLocked = false
        return { run: spark.run, config: s.settings, door: spark.door.id, mana: spark.caster.mana, max: spark.caster.maxMana }
    })
    assert.ok(start.mana < start.max)
    const casts = []
    for (let i = 0; i < 4; i++) {
        if (i === 1) {
            await p.keyboard.press("e")
            await wait(p, () => spark.door.open && spark.caster.visible)
        }
        if (i === 3) await toggle(false)
        await p.waitForFunction(i => spark.casts.length > i, i, { timeout: 90000 })
        const sample = await p.evaluate(i => spark.casts[i], i)
        casts.push(sample)
        t.diagnostic(JSON.stringify(sample))
        assert.ok(sample.fighting && sample.targetLoss > 0)
        assert.equal(sample.mana, sample.max)
        assert.equal(sample.manaAfter, 0)
        assert.equal(sample.clear, i !== 0)
        if (i === 1 || i === 2) {
            assert.ok(sample.loss > 0)
            assert.deepEqual(sample.numbers, [Math.round(sample.loss)])
            assert.equal(sample.hits, 1)
            assert.ok(sample.onCaster && sample.rendered)
        } else {
            assert.equal(sample.loss, 0)
            assert.deepEqual(sample.numbers, [])
            assert.equal(sample.hits, 0)
        }
    }
    if (process.env.ADVENTURE_SHOTS) {
        await writeFile(`${process.env.ADVENTURE_SHOTS}/ionic-spark.json`, JSON.stringify({ ...start, casts }, null, 2) + "\n")
    }
})
