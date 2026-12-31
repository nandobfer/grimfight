import { solarArena } from "../support/solarArena"
import { expect, it } from "vitest"
import { solarSounds } from "../../src/game/systems/Audio/HeroAbilityAudioCatalog"
it("anchors the slam and wave to the cast origin and the warning to the victim", () => {
    const { audio, emit, fill, tick, victim, enemy } = solarArena()
    enemy()
    audio()
    fill()
    tick(500)
    for (const k of ["solarWings", "solarStrike", "solarWave"]) {
        const calls = emit.mock.calls.filter((c) => c[0] === k)
        expect(calls).toHaveLength(1)
        expect(calls[0][4]).toBe(k === "solarWings" ? victim : undefined)
        expect(calls[0][1]).toMatchObject({ x: 120, y: 120 })
    }
    expect(new Set(Object.values(solarSounds).flatMap((s) => s.files)).size).toBe(24)
})
