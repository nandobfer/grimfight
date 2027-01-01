import { it, expect, vi } from "vitest"
import { arena, legion } from "../support/legionArena"
import { legionSounds } from "../../src/game/systems/Audio/FallenLegionAudioCatalog"
it("emits one collective command, includes the threatened creature, stops on interruption", () => {
    const { scene, u, t, cast, hit, l } = arena()
    const emit = vi.fn(),
        cancelCue = vi.fn()
    Object.assign(scene, { audioDirector: { emit, cancelCue } })
    cast()
    u.landAttack()
    hit()
    expect(emit.mock.calls.filter(([id]) => id === "legionThrust").map((args) => args[4])).toEqual([t])
    expect(emit.mock.calls.filter(([id]) => id === "legionOrder")).toHaveLength(1)
    u.frozen = true
    l.tick(legion.prepare)
    expect(cancelCue).toHaveBeenCalledOnce()
    expect(l.state?.phase).toBe("waiting")
    for (const s of Object.values(legionSounds)) expect(new Set(s.files).size).toBe(3)
})
