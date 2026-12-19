import { natureArena } from "../support/natureArena"
import { expect, it, vi } from "vitest"
import { Chichi } from "../../src/game/creature/classes/Chichi"
import { WindRazor } from "../../src/game/objects/Projectile/WindRazor"
import { LeavesFx } from "../../src/game/fx/LeavesFx"

function setup(row: "front" | "middle" | "back") {
    const arena = natureArena()
    Object.assign(arena.playerTeam.minions, { activeTraits: [] })
    const hero = arena.addPlayer(new Chichi(arena.scene, "master"))
    hero.target = arena.victim
    arena.hero.health /= 2
    vi.spyOn(hero, "getPlacement").mockReturnValue(row)
    const summonSchedule = vi.spyOn(arena.scene, "scheduleRoundCall")
    hero.castAbility()
    const summonDelays = summonSchedule.mock.calls.map(([delay]) => delay)
    summonSchedule.mockRestore()
    return { ...arena, ally: arena.hero, hero, clone: hero.clone!, summonDelays }
}

it("front provokes and heals its own clone", () => {
    const { hero, clone, victim } = setup("front")
    expect(victim.target).toBe(clone)
    const heal = vi.spyOn(clone, "heal")
    hero.landAttack()
    expect(heal).toHaveBeenCalledWith(expect.any(Number), { healer: hero, source: "Enveloping Mist" })
})

it("creates no burst if the arena cannot fit a clone", () => {
    const arena = natureArena()
    Object.assign(arena.playerTeam.minions, { activeTraits: [] })
    Object.assign(arena.scene.arenaBounds, { left: 0, right: 1, top: 0, bottom: 1 })
    const hero = arena.addPlayer(new Chichi(arena.scene, "blocked"))
    const burst = vi.spyOn(LeavesFx.prototype, "initAnimation")
    vi.spyOn(console, "warn").mockImplementation(() => {})
    hero.castAbility()
    expect(hero.clone).toBeUndefined()
    expect(burst).not.toHaveBeenCalled()
})

it.each(["round", "expiry", "destroy"])("cancels the pending orb on %s even across another invocation", (reason) => {
    const { hero, clone, scene, frame, overlaps, summonDelays } = setup("middle")
    // Pin the legacy invocation deadline independently of the scheduled callback.
    if (reason === "expiry") {
        const deadline = 5000
        expect(summonDelays).toContain(deadline)
        frame(deadline - 1)
        expect(hero.clone).toBe(clone)
        expect(clone.active).toBe(true)
    }
    const launch = vi.spyOn(WindRazor.prototype, "fire")
    const burst = vi.spyOn(LeavesFx.prototype, "initAnimation")
    const schedule = vi.spyOn(scene, "scheduleRoundCall")
    hero.landAttack()
    const shot = overlaps.find((o) => o.projectile instanceof WindRazor)!.projectile
    expect(shot.active).toBe(false)
    expect(shot.visible).toBe(true)
    if (reason === "round") scene.disposeRoundResources()
    else if (reason === "destroy") clone.destroy()
    else frame(1)
    expect(shot.active).toBe(false)
    expect(overlaps.filter((o) => o.projectile === shot).every((o) => o.destroyed)).toBe(true)
    expect(burst).toHaveBeenCalledTimes(reason === "expiry" ? 1 : 0)
    if (reason === "expiry") expect(burst.mock.contexts[0]).toMatchObject({ sprite: "fx-ki-clone-departure" })
    expect(hero.clone).toBeUndefined()
    hero.castAbility()
    const next = hero.clone
    expect(next).not.toBe(clone)
    frame(schedule.mock.calls[0][0] + 1)
    expect(launch).not.toHaveBeenCalled()
    expect(hero.clone).toBe(next)
})

it("freezing a summoned clone discards its pending orb and leaves the summon alive", () => {
    const { hero, clone, scene, frame } = setup("middle")
    const launch = vi.spyOn(WindRazor.prototype, "fire")
    const schedule = vi.spyOn(scene, "scheduleRoundCall")
    hero.landAttack()
    clone.frozen = true
    clone.frozen = false
    frame(schedule.mock.calls[0][0])
    expect(launch).not.toHaveBeenCalled()
    expect(hero.clone).toBe(clone)
    expect(clone.active).toBe(true)
})

it("launches a prepared Ki Orb if the clone dies but its invocation and target remain", () => {
    const { hero, clone, scene, frame, victim } = setup("middle")
    clone.target = victim
    const launch = vi.spyOn(WindRazor.prototype, "fire")
    const schedule = vi.spyOn(scene, "scheduleRoundCall")
    hero.landAttack()
    clone.die()
    expect(clone.active).toBe(false)
    expect(hero.clone).toBe(clone)
    expect(clone.target).toBe(victim)
    expect(launch).not.toHaveBeenCalled()
    frame(schedule.mock.calls[0][0])
    expect(launch).toHaveBeenCalledOnce()
    expect(launch.mock.calls[0][0]).toBe(victim)
})

it("keeps the summon when the master dies and the launched shot when the summon ends", () => {
    const { hero, clone, scene, frame, overlaps } = setup("middle")
    const schedule = vi.spyOn(scene, "scheduleRoundCall")
    hero.landAttack()
    hero.die()
    expect(hero.clone).toBe(clone)
    frame(schedule.mock.calls[0][0])
    hero.destroyClone()
    const overlap = overlaps.find((o) => o.projectile instanceof WindRazor)!
    expect(overlap.projectile.active).toBe(true)
    expect(overlap.destroyed).toBe(false)
})

it.each([0, 1])("aims at launch but allows interception through overlap %i", (index) => {
    const { hero, clone, enemy, scene, overlaps, frame } = setup("middle")
    const aim = enemy(),
        interceptor = enemy()
    const hit = vi.spyOn(interceptor, "takeDamage")
    const launch = vi.spyOn(WindRazor.prototype, "fire")
    const schedule = vi.spyOn(scene, "scheduleRoundCall")
    hero.landAttack()
    const overlap = overlaps.filter((o) => o.projectile instanceof WindRazor)[index]
    const touch = () => overlap.callback(overlap.projectile, interceptor)
    touch()
    expect(hit).not.toHaveBeenCalled()
    clone.target = aim
    frame(schedule.mock.calls[0][0])
    expect(launch.mock.calls[0][0]).toBe(aim)
    touch()
    touch()
    expect(hit).toHaveBeenCalledTimes(1)
    expect(hit.mock.calls[0][5]).toBe("Ki Orb")
    expect(overlap.destroyed).toBe(true)
})

it("back uses the lowest health ratio and keeps Vivify separate from periodic healing", () => {
    const { hero, clone, ally } = setup("back")
    expect(clone.target).toBe(ally)
    clone.healerUpdate()
    const hot = clone.renewingMist!
    const heal = vi.spyOn(ally, "heal")
    hero.landAttack()
    hot.update(hot.tickRate * 2.5)
    expect(heal.mock.calls.map((c) => c[1]?.source)).toEqual(["Vivify", ...Array(3).fill("Renewing Mist")])
    expect(heal.mock.calls.every((c) => c[1]?.healer === hero)).toBe(true)
    hero.destroyClone()
    hot.update(hot.duration)
    expect(heal).toHaveBeenCalledTimes(4)
})

it.each([1, 2, 4])("delivers the configured healing total through regular or accelerated updates (%ix)", (speed) => {
    const { hero, clone, ally } = setup("back")
    clone.healerUpdate()
    const hot = clone.renewingMist!
    vi.spyOn(hero, "calculateDamage").mockImplementation((value) => ({ value, crit: false }))
    // The timer double never advances sprite animations. One-shot playback is tested separately.
    hot.fx = undefined
    const heal = vi.spyOn(ally, "heal")
    const dt = (hot.tickRate * speed) / 3
    while (hot.isActive) hot.update(dt)
    const count = Math.ceil(hot.duration / hot.tickRate)
    expect(heal).toHaveBeenCalledTimes(count)
    expect(heal.mock.calls.reduce((sum, [value]) => sum + value, 0)).toBeCloseTo((count * hot.value * hot.tickRate) / hot.duration)
})
