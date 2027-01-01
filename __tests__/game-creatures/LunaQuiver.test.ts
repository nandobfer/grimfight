import { it, expect, vi } from "vitest"
import { setup } from "../support/lunaArena"
import Phaser from "phaser"
import { salvo, steer } from "../../src/game/creature/classes/luna/LunaQuiver"
import { LunarArrow } from "../../src/game/objects/Projectile/LunarArrow"
import { ArcanistTrait } from "../../src/game/systems/Traits/ArcanistTrait"
import { AdventureCombatState } from "../../src/game/systems/Adventure/AdventureCombatState"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { CombatClock } from "../../src/game/systems/CombatClock"

it("starts the second volley clock at attack impact inside the same update", () => {
    const { scene, u, t } = setup("middle")
    const clock = (scene.combatClock = new CombatClock())
    const ids = new Map([[t, "enemy"]])
    vi.mocked(Phaser.Math.RND.frac).mockReturnValue(0)
    scene.events.once("update", () => u.landAttack())
    u.landAttack()
    const tick = (ms: number) => {
        clock.advance(ms)
        scene.events.emit("update", clock.nowMs, ms)
    }
    const first = (volley: number) => u.quiver!.snapshot(ids).find(s => s.volley === volley && s.kind === "arcane")!
    tick(16)
    expect(first(1).wait).toBe(84)
    expect(first(2).wait).toBe(100)
    tick(99)
    expect(first(2).wait).toBe(1)
    tick(1)
    expect(first(2).wait).toBe(0)
})
it("Arcanist raises only the next volley; Kraken and Guinsoo advance once", () => {
    const { scene, u, t, resolveProjectiles } = setup("middle")
    for (const key of ["krakenslayer", "guinsoo"]) u.equipItem(ItemRegistry.create(key, scene), true)
    u.refreshStats()
    u.target = t
    const trait = new ArcanistTrait(["luna", "yue"])
    trait.activeStage = 2
    u.adventureCombat = new AdventureCombatState(u, () => {})
    trait.applyModifier(u)
    const ids = new Map([[t, "enemy"]])
    const ad = u.attackDamage,
        speed = u.attackSpeed
    u.landAttack()
    const before = u.quiver!.snapshot(ids)
    resolveProjectiles()
    expect(u.attackDamage).toBeGreaterThan(ad)
    expect(u.attackSpeed).toBeGreaterThan(speed)
    const primary = [u.attackDamage, u.attackSpeed]
    scene.events.emit("update", 0, 500)
    resolveProjectiles()
    expect([u.attackDamage, u.attackSpeed]).toEqual(primary)
    for (let i = 0; i < 20; i++) u.emit("adventure-combat-time", u.adventureCombat.arcane.period)
    u.landAttack()
    expect(u.quiver!.snapshot(ids).length).toBeGreaterThan(before.length)
})
it.each([
    [0, 1],
    [49, 1],
    [50, 2],
    [100, 3],
    [500, 11],
    [10000, 201],
])("AP %i generates %i independent arrows", (ap, count) => {
    const roll = vi.fn(() => 0.5),
        shots = salvo(ap, 100, roll)
    expect(roll).toHaveBeenCalledTimes(count)
    expect(shots).toHaveLength(count)
    expect(new Set(shots.map((s) => s.bend)).size).toBe(count)
    for (const { bend } of shots) {
        expect(Math.abs(steer(160, 0, bend))).toBeGreaterThan(0.2)
        expect(Math.abs(steer(20, 0, bend))).toBeLessThan(Math.abs(steer(160, 0, bend)))
    }
    expect(shots.every((s) => s.wait >= 100 && s.wait <= 450 && s.power === 35)).toBe(true)
})
it.each(["min", "max"])("launches staggered arrows with fixed Holy power at %s damage spread", (edge) => {
    const { scene, u, t, overlaps, resolveProjectiles } = setup("middle")
    u.addStatValue("attackDamage", 100 - u.attackDamage)
    u.addStatValue("abilityPower", 100 - u.abilityPower)
    t.addStatValue("armor", -t.armor)
    vi.spyOn(u, "tryCrit").mockReturnValue(false)
    vi.mocked(Phaser.Math.RND.frac).mockReturnValue(0.5)
    u.landAttack()
    resolveProjectiles()
    const initial = t.health
    const shots = [...new Set(overlaps.map((o) => o.projectile))].filter(
        (s): s is LunarArrow => s instanceof LunarArrow && s.kind === "arcane",
    )
    const spread = vi.spyOn(Phaser.Math, "FloatBetween").mockImplementation((min, max) => (edge === "min" ? min : max))
    try {
        let elapsed = 0
        for (const [i, at] of [200, 300, 450].entries()) {
            scene.events.emit("update", at, at - elapsed)
            elapsed = at
            expect(shots.filter((s) => s.active && s.body.enable)).toHaveLength(1)
            expect(shots.filter((s) => s.active && !s.body.enable)).toHaveLength(2 - i)
            resolveProjectiles()
            expect(initial - t.health).toBe(35 * (i + 1))
        }
        expect(shots.every((s) => !s.active)).toBe(true)
    } finally {
        spread.mockRestore()
    }
})
it("samples the actual path after physics and reuses the same trail until disposal", () => {
    const { scene, u, overlaps } = setup("middle")
    u.addStatValue("abilityPower", -u.abilityPower)
    const sprites = vi.spyOn(scene.add, "sprite")
    const before = scene.events.listenerCount("postupdate")
    u.landAttack()
    const shot = overlaps.map((o) => o.projectile).find((s): s is LunarArrow => s instanceof LunarArrow && s.kind === "arcane")!
    scene.events.emit("postupdate")
    expect(sprites).not.toHaveBeenCalled()
    scene.events.emit("update", 0, 500)
    scene.events.emit("postupdate")
    const links = sprites.mock.results.map((r) => r.value)
    expect(links).toHaveLength(3)
    const x = shot.x,
        y = shot.y
    scene.events.emit("update", 500, 16)
    shot.setPosition(x + 12, y + 5).setDepth(8)
    scene.events.emit("postupdate")
    expect([links[0].x, links[0].y, links[0].depth]).toEqual([x + 6, y + 2.5, 7])
    expect(links[0].rotation).toBeCloseTo(Math.atan2(5, 12))
    expect(links[0].scaleX * links[0].width * 0.9).toBeCloseTo(13)
    for (let i = 0; i < 10; i++) {
        shot.setPosition(shot.x + 10, shot.y - 4)
        scene.events.emit("postupdate")
    }
    expect(sprites).toHaveBeenCalledTimes(links.length)
    scene.events.emit("gamestate")
    expect(links.every((s) => !s.active)).toBe(true)
    expect(scene.events.listenerCount("postupdate")).toBe(before)
})
it("keeps previous volleys intact while AP grows", () => {
    const { u, t, scene } = setup("middle")
    const ids = new Map([[t, "t"]])
    u.landAttack()
    const before = u.quiver!.snapshot(ids)
    u.addStatValue("abilityPower", 50)
    u.landAttack()
    expect(u.quiver!.snapshot(ids)).toHaveLength(2 * before.length + 1)
    scene.events.emit("update", 0, 451)
    expect(u.quiver!.snapshot(ids).every((s) => !s.wait)).toBe(true)
    scene.events.emit("gamestate")
    expect(u.quiver!.snapshot(ids)).toEqual([])
})
