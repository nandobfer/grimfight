import { it, expect, vi } from "vitest"
import { setup } from "../support/lunaArena"
import { profile } from "../../src/game/systems/Audio/CombatAudioProfiles"
import { lunarCue } from "../../src/game/systems/Audio/LunaAudio"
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
