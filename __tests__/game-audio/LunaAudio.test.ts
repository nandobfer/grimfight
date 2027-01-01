import { it, expect, vi } from "vitest"
import { setup } from "../support/lunaArena"
import { profile } from "../../src/game/systems/Audio/CombatAudioProfiles"
import { lunarCue } from "../../src/game/systems/Audio/LunaAudio"
it.each(["holyTouch", "absorb", "block"])("confirms just %s for one arcane impact", (expected) => {
    const { scene, u, t, resolveProjectiles } = setup("middle")
    u.addStatValue("abilityPower", -u.abilityPower)
    u.landAttack()
    resolveProjectiles()
    t.addStatValue("armor", (expected === "block" ? 100 : 0) - t.armor)
    if (expected === "absorb") t.gainShield(t.maxHealth)
    const emit = vi.fn()
    Object.assign(scene, { audioDirector: { emit } })
    scene.events.emit("update", 500, 500)
    resolveProjectiles()
    expect(emit.mock.calls.map(([cue, , actor, , victim]) => [cue, actor === u, victim === t])).toEqual([[expected, true, true]])
})
it("selects the actual weapon and plays one materialization per salvo", () => {
    const { scene, u } = setup("middle")
    expect(profile(u).weapon).toBe("bow")
    const emit = vi.fn()
    Object.assign(scene, { audioDirector: { emit } })
    u.landAttack()
    scene.events.emit("update", 0, 500)
    expect(emit.mock.calls.filter(([key]) => key === "holyFlight")).toHaveLength(1)
    expect(lunarCue("luna", "holyFlight")).toBe(true)
    expect(lunarCue("luna", "bearForm")).toBe(false)
    expect(profile({ name: "luna", aspect: "back" }).weapon).toBe("staff")
    expect(profile({ name: "luna", aspect: "front" }).weapon).toBe("sword")
})
