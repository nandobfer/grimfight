import { it, expect, vi } from "vitest"
import { finishVolley, setup } from "../support/lunaArena"
import { LunarArrow } from "../../src/game/objects/Projectile/LunarArrow"
it("rolls each holy hit independently from the captured attack damage", () => {
    const { u, t, scene, resolveProjectiles } = setup("middle")
    u.addStatValue("attackDamage", 100 - u.attackDamage)
    u.addStatValue("abilityPower", 100 - u.abilityPower)
    const roll = vi.spyOn(u, "tryCrit").mockReturnValue(false)
    const hits = vi.spyOn(t, "takeDamage")
    u.landAttack()
    u.addStatValue("attackDamage", 20)
    resolveProjectiles()
    roll.mockReturnValueOnce(false).mockReturnValueOnce(true).mockReturnValueOnce(false)
    scene.events.emit("update", 0, 500)
    resolveProjectiles()
    const extra = hits.mock.calls.filter((c) => c[5] === "Aljava Celestial")
    expect(extra.map((c) => c[3])).toEqual([false, true, false])
    expect(extra.map((c) => c[2])).toEqual(["holy", "holy", "holy"])
    expect(extra.map((c) => c[0])).toEqual([35, 35 * u.critDamageMultiplier, 35])
})
it("only the primary hit runs attack hooks; adjacent units cannot intercept", () => {
    const { u, t, scene, other, overlaps, resolveProjectiles } = setup("middle")
    const basic = vi.spyOn(u, "onHit")
    u.landAttack()
    scene.events.emit("update", 0, 500)
    const shots = [...new Set(overlaps.map((o) => o.projectile))].filter((s) => s instanceof LunarArrow)
    expect(shots.length).toBeGreaterThan(1)
    for (const s of shots) {
        expect((s.width * s.scale * 28) / 40).toBeCloseTo(s.kind === "arrow" ? 24 : 20)
        expect(s.body.offset.x + s.body.sourceWidth / 2).toBe(s.width / 2)
        expect((s.body.sourceWidth * s.scale) / 2).toBeCloseTo(2)
        s.onHit(other)
        expect(s.active).toBe(true)
    }
    resolveProjectiles()
    expect(t.health).toBeLessThan(10000)
    expect(other.health).toBe(10000)
    expect(basic).toHaveBeenCalledTimes(1)
    expect(shots.every((s) => !s.active)).toBe(true)
})
it.each([10, 500])("redirects after %i ms", (dt) => {
    const arena = setup("middle")
    const { u, t, other, scene } = arena
    u.landAttack()
    scene.events.emit("update", 0, dt)
    t.active = false
    scene.events.emit("update", dt, 10)
    const shots = u.quiver!.snapshot(new Map([[other, "next"]]))
    expect(shots.length).toBeGreaterThan(0)
    expect(shots.every((s) => s.kind === "arcane")).toBe(true)
    finishVolley(arena, shots.length)
})
it.each([10, 500])("dissipates without a nearby replacement after %i ms", (dt) => {
    const { u, t, other, scene } = setup("middle")
    u.landAttack()
    scene.events.emit("update", 0, dt)
    t.active = false
    other.setPosition(u.x + u.calculateAttackRange() * 2, u.y)
    scene.events.emit("update", dt, 10)
    expect(
        u.quiver!.snapshot(
            new Map([
                [other, "far"],
                [t, "old"],
            ]),
        ),
    ).toEqual([])
    expect(other.health).toBe(10000)
})
it("dissipates when all enemies are gone", () => {
    const { u, t, other, scene } = setup("middle")
    u.landAttack()
    t.active = false
    other.active = false
    scene.events.emit("update", 0, 10)
    expect(
        u.quiver!.snapshot(
            new Map([
                [other, "next"],
                [t, "old"],
            ]),
        ),
    ).toEqual([])
})
