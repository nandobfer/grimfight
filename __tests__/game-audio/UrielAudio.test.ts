import { solarArena } from "../support/solarArena"
import { expect, it } from "vitest"
import { solarSounds } from "../../src/game/systems/Audio/HeroAbilityAudioCatalog"
it("groups the slam and wave while retaining the actual victim", () => {
    const { audio, emit, fill, tick, victim, enemy } = solarArena()
    enemy()
    audio()
    fill()
    tick(500)
    for (const k of ["solarWings", "solarStrike", "solarWave"]) {
        const calls = emit.mock.calls.filter((c) => c[0] === k)
        expect(calls).toHaveLength(1)
        expect(calls[0][4]).toBe(victim)
    }
    expect(new Set(Object.values(solarSounds).flatMap((s) => s.files)).size).toBe(24)
})
