const { test } = require("node:test")
const assert = require("node:assert/strict")
const { party, wait, click } = require("./economyBrowser.cjs")

test("Frost Strike mantém a janela parcial e só acerta o segundo guarda ao retomar", async (t) => {
    process.env.PARTY_PREVIEW = "1"
    process.env.DUNGEON_SIZE = "Pequena"
    process.env.DUNGEON_SEED = "12"
    const [p] = await party(t, "frost", false, "Maximus")
    const before = await p.evaluate(async () => {
        const { EventBus } = await import("/src/game/tools/EventBus.ts")
        EventBus.emit("party-preview", "+arthas")
        const { unit } = [...s.formation.npc.values()][0]
        const [, first, second] = s.groups.at(-1).agents.map((a) => a.actor)
        h.teleportTo(2520, 2000)
        unit.teleportTo(2560, 2000)
        first.teleportTo(2610, 2000)
        second.teleportTo(2810, 2000)
        s.groups.at(-1).agents[0].actor.teleportTo(2810, 1930)
        unit.target = first
        unit.castsCount = 1
        unit.castAbility()
        const start = s.combatClock.nowMs
        return new Promise((resolve) => {
            const save = () => {
                if (s.combatClock.nowMs - start < 180) return
                s.events.off("postupdate", save)
                s.scene.pause()
                first.teleportTo(2650, 2000)
                s.autosave.request()
                const pending = s.autosave.pending
                const ok = s.autosave.flush()
                const state = JSON.parse(localStorage.getItem("grimfight:adventure:expedition:preview:party"))
                resolve({ pending, ok, area: state.floor.actors.find((a) => a.name === "arthas")?.actions.frost?.[0] })
            }
            s.events.on("postupdate", save)
        })
    })
    assert.ok(before.ok && before.pending)
    assert.deepEqual(before.area.hit, ["11:1"])
    const invalid = await p.evaluate(async () => {
        const { AdventurePersistence } = await import("/src/game/systems/Adventure/Expedition/AdventurePersistence.ts")
        const { ItemRegistry } = await import("/src/game/systems/Items/ItemRegistry.ts")
        const store = new AdventurePersistence(ItemRegistry)
        const saved = store.read()
        return [{ target: "missing" }, { hit: ["11:1", "11:1"] }, { clock: { remaining: 0, accumulator: 0 } }].map((change) => {
            const next = structuredClone(saved)
            next.revision++
            Object.assign(next.floor.actors.find((a) => a.name === "arthas").actions.frost[0], change)
            try {
                store.write(saved, next)
            } catch (error) {
                return error.message === "Andar inválido" && store.read().revision === saved.revision
            }
            return false
        })
    })
    assert.deepEqual(invalid, [true, true, true])
    await p.reload()
    await p.evaluate(async () => {
        const { EventBus } = await import("/src/game/tools/EventBus.ts")
        EventBus.once("game-ready", (scene) => {
            const { unit } = [...scene.formation.npc.values()][0]
            const [, first, second] = scene.groups.at(-1).agents.map((a) => a.actor)
            const areas = () =>
                scene.children.list
                    .filter((f) => f.sprite === "fx-froststrike-wide" && f.caster === unit && f.active && f.window.active)
                    .map((f) => ({
                        x: f.x,
                        y: f.y,
                        rotation: f.rotation,
                        scaleFactor: f.scaleFactor,
                        damage: f.baseDamage,
                        clock: f.window.snapshot(),
                        target: f.target === first ? "11:1" : "other",
                        hit: [...f.damagedEnemies].map((u) => (u === first ? "11:1" : "other")),
                    }))
            const initial = areas()[0]
            const hits = []
            for (const u of [first, second]) {
                const take = u.takeDamage.bind(u)
                u.takeDamage = (...args) => {
                    if (args[1] === unit && args[2] === "cold") hits.push(u === first ? "first" : "second")
                    return take(...args)
                }
            }
            second.teleportTo(2570, 1950)
            const start = scene.combatClock.nowMs
            const check = () => {
                const elapsed = scene.combatClock.nowMs - start
                if (elapsed < 1200) return
                scene.events.off("postupdate", check)
                window.result = { initial, hits, remaining: areas().length }
            }
            scene.events.on("postupdate", check)
        })
    })
    await click(p, "Jogar")
    await click(p, "Aventura")
    await click(p, /Continuar sozinho/i)
    await wait(p, () => !!window.result)
    assert.deepEqual(await p.evaluate(() => window.result), { initial: before.area, hits: ["second"], remaining: 0 })
})
