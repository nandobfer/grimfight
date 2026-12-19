import { expect, it, vi } from "vitest"
vi.mock("phaser", async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    Object.assign(globalThis, { Phaser: runtime })
    return new Proxy(
        { __esModule: true },
        { get: (target, key) => (key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key]), has: () => true },
    )
})
import { createCombatArena } from "../support/combatArena"
import { Lucio } from "../../src/game/creature/classes/Lucio"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { Dot } from "../../src/game/objects/StatusEffect/Dot"
import { PoisonBubble } from "../../src/game/objects/Projectile/PoisonBubble"
import { calculateLucioPoisonBubbleTickDamage } from "../../src/game/creature/classes/LucioPoisonBubble"

it.each(["basic", "nova", "minion"])("preserves independent poison, credit and triggers for %s", (kind) => {
    const arena = createCombatArena()
    const { scene, enemyTeam } = arena
    const lucio = arena.addPlayer(new Lucio(scene, "caster"))
    const aim = arena.addEnemy(new Skeleton(scene), 200, 0)
    const victim = arena.addEnemy(new Skeleton(scene), 100, 0)
    if (kind === "minion") {
        enemyTeam.remove(victim)
        enemyTeam.minions.add(victim)
    }
    lucio.target = aim
    const hit = vi.fn(),
        proc = vi.spyOn(lucio, "onHit"),
        damage = vi.spyOn(victim, "takeDamage")
    victim.on("basic-attack-taken", hit)
    const nova = kind === "nova",
        factor = nova ? 1.75 : 1
    const spawn = vi.spyOn(scene.add, "sprite")
    try {
        if (nova) lucio.castAbility(factor)
        else lucio.landAttack()
        const contacts = arena.overlaps.filter((o) => o.group === (kind === "minion" ? enemyTeam.minions : enemyTeam))
        expect(contacts.length).toBe(nova ? 12 : 1)
        const angles = contacts.map((_, i) => (2 * Math.PI * i) / contacts.length)
        contacts.forEach(({ projectile }, i) => {
            const shot = projectile as PoisonBubble
            expect([shot.x, shot.y]).toEqual([lucio.x, lucio.y - 16])
            if (nova) {
                expect(shot.body.velocity.x).toBeCloseTo(shot.speed * Math.cos(angles[i]))
                expect(shot.body.velocity.y).toBeCloseTo(shot.speed * Math.sin(angles[i]))
            }
        })
        if (nova) lucio.emit("died")
        const hits = contacts.slice(0, 2)
        for (const c of hits) {
            c.callback(c.projectile, victim)
            ;(c.projectile as PoisonBubble).onHitWall()
        }
        expect(spawn.mock.calls.filter((c) => c[2] === "fx-poison-bubble-burst")).toHaveLength(hits.length)
        expect(aim.statusEffects.size).toBe(0)
        expect(damage).not.toHaveBeenCalled()
        expect(proc).toHaveBeenCalledTimes(nova ? 0 : 1)
        expect(hit).toHaveBeenCalledTimes(nova ? 0 : 1)
        if (!nova) expect(hit).toHaveBeenCalledWith(0, lucio)
        const dots = [...victim.statusEffects].filter((d) => d instanceof Dot)
        expect(dots).toHaveLength(hits.length)
        victim.health = victim.maxHealth = 100000
        vi.spyOn(lucio, "calculateDamage").mockImplementation((value) => ({ value, crit: false }))
        for (const dot of dots) dot.update(dot.tickRate * 1.5)
        expect(damage).toHaveBeenCalledTimes(hits.length * 2)
        for (const [value, owner, type] of damage.mock.calls) {
            expect(value).toBeCloseTo(calculateLucioPoisonBubbleTickDamage(lucio.abilityPower, factor))
            expect(owner).toBe(lucio)
            expect(type).toBe("poison")
        }
    } finally {
        scene.disposeRoundResources()
        vi.restoreAllMocks()
    }
})
