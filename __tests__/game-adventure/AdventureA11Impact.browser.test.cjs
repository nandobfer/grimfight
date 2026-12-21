const test = require("node:test")
const assert = require("node:assert/strict")
const { party, click, wait, shot } = require("./economyBrowser.cjs")
Object.assign(process.env, {
    EXPEDITION_PREVIEW: "1",
    DUNGEON_SIZE: "Pequena",
    DUNGEON_SEED: "42",
})

for (const label of ["Catedral Congelada", "Floresta Esquecida"])
    test(label, async (t) => {
        process.env.DUNGEON_THEME = label
        const [p] = await party(t, "impacto-" + label, false, "Laherce")
        await click(p, /Antessala/i)
        await wait(p, () => s.geometry.interaction.near?.bounds.gate)
        await p.keyboard.press("e")
        await click(p, "Enfrentar")
        await wait(p, () => s.expedition.phase === "battle")
        const results = await p.evaluate(async () => {
            const { hit } = await import("/src/game/systems/Adventure/Expedition/AdventureStrike.ts")
            const { boss, center, markers, ruler } = s.expedition
            const results = []
            ruler.teleportTo(center.x, center.y)
            // Resolve the immobilizing attack last: freeze prevents subsequent teleports.
            for (const index of [0, 1, 3, 2]) {
                h.teleportTo(center.x + 24, center.y)
                h.health = h.maxHealth
                boss.resume({ index, cooldown: 0, enraged: false })
                boss.tick(1, [h])
                const warning = boss.strike
                if (!warning || !hit(warning, h)) throw Error("Sem ameaça: " + index)
                // Observe the scene's own rendering while the attack is still winding up.
                const remaining = warning.remaining
                await new Promise((resolve) => s.events.once("postupdate", resolve))
                if (boss.strike !== warning || warning.remaining >= remaining || warning.remaining <= 0)
                    throw Error("Preparação não avançou: " + warning.name)
                const traced = ({ x, y }) => markers.commandBuffer.some((v, i, buffer) => v === x && buffer[i + 1] === y)
                const paths = warning.lanes?.flatMap((lane) => {
                    if (lane.regions) return lane.regions
                    const dx = lane.radius * Math.sin(lane.angle), dy = -lane.radius * Math.cos(lane.angle)
                    return [[lane.origin, lane.points[0]].map(({ x, y }) => ({ x: x + dx, y: y + dy }))]
                }) ?? [warning.points]
                if (!markers.visible || markers.alpha <= 0 || !paths.length || !paths.every((path) => path.every(traced)))
                    throw Error("Sem aviso: " + warning.name)
                const saved = boss.snapshot(),
                    hp = h.health
                const escape = [-112, 112, -80, 80]
                    .flatMap((x) =>
                        [-112, 112, -80, 80].map((y) => ({
                            x: center.x + x,
                            y: center.y + y,
                        })),
                    )
                    .find((q) => !hit(warning, q))
                h.teleportTo(escape.x, escape.y)
                if (hit(warning, h)) throw Error("Não saiu da área: " + warning.name)
                boss.tick(warning.remaining, [h])
                if (h.health !== hp) throw Error("Dano após esquiva: " + warning.name)
                boss.resume(saved)
                h.teleportTo(center.x + 24, center.y)
                const texts = () => s.children.list.filter((o) => o.visible && o.alpha > 0 && o.front?.visible)
                const prior = new Set(texts())
                const particles = () => {
                    const found = new Set()
                    for (const e of s.children.list)
                        if (e.visible && e.alpha > 0 && e.forEachAlive && e.texture?.key.includes("blood"))
                            e.forEachAlive((a) => {
                                if (a.alpha > 0 && Math.hypot(e.x + a.x - h.x, e.y + a.y - h.y) < 4) found.add(a)
                            })
                    return found
                }
                const old = particles()
                boss.tick(saved.strike.remaining, [h])
                const damage = hp - h.health
                const text = texts().find((o) => !prior.has(o) && Math.abs(o.x - h.x) <= 3 && o.y < h.y && o.y > h.y - 80)
                results.push({
                    name: warning.name,
                    damage,
                    text: text?.front.text,
                    particles: [...particles()].filter((a) => !old.has(a)).length,
                })
            }
            return results
        })
        t.diagnostic(JSON.stringify(results))
        await shot(p, "feedback-" + label)
        assert.equal(results.length, 4)
        for (const r of results) {
            assert.ok(r.damage > 0, r.name)
            assert.equal(r.text, String(Math.round(r.damage)), r.name)
            assert.ok(r.particles > 0, r.name)
        }
    })
