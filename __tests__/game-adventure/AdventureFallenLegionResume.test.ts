import { it, expect, vi } from "vitest"
import { arena, legion } from "../support/legionArena"
import { pendingCombat, resumeCombat } from "../../src/game/systems/Adventure/Expedition/AdventurePendingCombat"
import { validSave } from "../../src/game/systems/FallenLegion/FallenLegionRules"
import type { Creature } from "../../src/game/creature/Creature"
it.each([0, 0.25, 0.5, 0.75, 1])("restores progress after absorbing %s of grant without recasting", (fraction) => {
    const { u, l, hit, cast, t } = arena(),
        ids = new Map<Creature, string>([
            [u, "hero"],
            [t, "enemy"],
        ])
    cast()
    const initial = u.shield
    u.gainShield(10)
    if (fraction) hit(initial * fraction)
    const pending = JSON.parse(JSON.stringify(pendingCombat(u, ids, 0)))
    const keys = new Set(ids.values())
    expect(validSave(pending.legion, u.shield, keys)).toBe(true)
    expect(validSave({ ...pending.legion, hit: ["absent"] }, u.shield, keys)).toBe(false)
    const v = arena()
    v.u.shield = u.shield
    const gain = vi.spyOn(v.u, "gainShield")
    resumeCombat(
        v.u,
        pending,
        new Map<string, Creature>([
            ["hero", v.u],
            ["enemy", v.t],
        ]),
    )
    expect(v.l.state).toEqual(l.state)
    expect(gain).not.toHaveBeenCalled()
    expect(v.u.manaLocked).toBe(true)
})
it("retains contacts during a march", () => {
    const { u, t, l, hit, cast } = arena()
    cast()
    hit()
    l.tick(legion.prepare + legion.advance * 0.5)
    const save = l.snapshot(new Map([[t, "enemy"]]))!
    expect(save.hit).toEqual(["enemy"])
    const v = arena()
    v.l.restore(save, new Map([["enemy", v.t]]))
    const damage = vi.spyOn(v.t, "takeDamage")
    v.l.tick(legion.advance)
    expect(damage).not.toHaveBeenCalled()
    expect(u.manaLocked).toBe(true)
})
it("honors legacy shieldLock for exactly one protection", () => {
    const { u, l, hit, cast } = arena()
    u.gainShield(30)
    const pending = pendingCombat(u, new Map([[u, "hero"]]), 0)
    resumeCombat(u, { ...pending, shieldLock: true }, new Map([["hero", u]]))
    expect(u.manaLocked).toBe(true)
    hit()
    expect(u.manaLocked).toBe(false)
    expect(l.state).toBeUndefined()
    cast()
    expect(l.state?.phase).toBe("guard")
})
