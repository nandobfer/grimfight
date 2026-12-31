import { it, expect, vi } from "vitest"
import { setup } from "../support/lunaArena"
import { pendingCombat, resumeCombat } from "../../src/game/systems/Adventure/Expedition/AdventurePendingCombat"
import { LunaProtection } from "../../src/game/creature/classes/luna/LunaProtection"
import { AdventureCombat } from "../../src/game/systems/Adventure/AdventureController"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"
it("resumes the pending attack frame exactly once before drawing a volley", () => {
    const { u, t, lastPlay } = setup("middle")
    class Controller extends AdventureCombat {
        decide() {}
        protected eligible() {
            return true
        }
    }
    u.control = new Controller(u, new AdventureEncounter("run", "local"), [])
    u.startAttack()
    const key = lastPlay(u)!
    Object.assign(u, { anims: { currentAnim: { key }, currentFrame: { index: 2 }, accumulator: 0, nextTick: 1 } })
    const state = pendingCombat(u, new Map([[t, "t"]]), 0)
    expect(state.pending).toBe("t")
    expect(state.lunarShots).toBeUndefined()
    const next = setup("middle")
    next.u.control = new Controller(next.u, new AdventureEncounter("run", "local"), [])
    resumeCombat(next.u, state, new Map([["t", next.t]]))
    expect(next.u.quiver).toBeUndefined()
    const ids = new Map([[next.t, "t"]])
    for (let i = 0; i < 2; i++) next.u.emit("animationupdate", { key }, { index: state.attack!.impact })
    expect(next.u.quiver!.snapshot(ids).filter((s) => s.kind === "arrow")).toHaveLength(1)
})
it("keeps the redirected target and excludes the already consumed primary hit", () => {
    const { u, t, scene, other, resolveProjectiles } = setup("middle")
    const ids = new Map([
        [t, "t"],
        [other, "other"],
    ])
    u.landAttack()
    resolveProjectiles()
    t.active = false
    scene.events.emit("update", 0, 200)
    const state = pendingCombat(u, ids, 200)
    expect(state.lunarShots?.length).toBeGreaterThan(0)
    expect(state.lunarShots?.every((s) => s.target === "other" && s.kind === "arcane")).toBe(true)
    scene.events.emit("gamestate")
    resumeCombat(
        u,
        state,
        new Map([
            ["t", t],
            ["other", other],
        ]),
    )
    expect(u.quiver!.snapshot(ids)).toEqual(state.lunarShots)
})
it("restores only the remaining protection without granting shield twice", () => {
    const { u } = setup("front")
    for (let j = 0; j < 200 && !u.shield; j++) u.regenMana(100)
    expect(u.shield).toBeGreaterThan(0)
    const full = u.shield
    u.loseShield(full / 2)
    expect(u.shield).toBe(full / 2)
    const state = pendingCombat(u, new Map(), 0)
    LunaProtection.live.get(u)!.destroy()
    const before = u.shield
    resumeCombat(u, state, new Map())
    expect(u.shield).toBe(before)
    expect(LunaProtection.live.get(u)?.amount).toBe(before)
})
it.each([0, 250, 500])("resumes after %i ms without additional rolls", (elapsed) => {
    const { u, t, scene } = setup("middle")
    const ids = new Map([[t, "t"]])
    u.landAttack()
    scene.events.emit("update", 0, elapsed)
    const state = JSON.parse(JSON.stringify(pendingCombat(u, ids, elapsed)))
    expect(state.lunarShots.length).toBeGreaterThan(1)
    scene.events.emit("gamestate")
    vi.mocked(Phaser.Math.RND.frac).mockClear()
    resumeCombat(u, state, new Map([["t", t]]))
    expect(u.quiver!.snapshot(ids)).toEqual(state.lunarShots)
    expect(Phaser.Math.RND.frac).not.toHaveBeenCalled()
})
