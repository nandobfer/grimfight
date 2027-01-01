import { it, expect, vi } from "vitest"
import { eclipseArena, finishVolley, setup } from "../support/lunaArena"
import { ECLIPSE_SHIELD_DURATION_MS as duration } from "../../src/game/creature/classes/luna/LunaAspects"
import { pendingCombat, resumeCombat } from "../../src/game/systems/Adventure/Expedition/AdventurePendingCombat"
import { LunaProtection } from "../../src/game/creature/classes/luna/LunaProtection"
import { AdventureCombat } from "../../src/game/systems/Adventure/AdventureController"
import { AdventureEncounter } from "../../src/game/systems/Adventure/AdventureEncounter"
import { LunarArrow } from "../../src/game/objects/Projectile/LunarArrow"
import { Luna } from "../../src/game/creature/classes/Luna"
import { Edno } from "../../src/game/creature/classes/Edno"
import { EDNO_AEGIS_DURATION_MS } from "../../src/game/creature/classes/EdnoAegis"

it.each([false, true])("spends Aegis before Blessing across a checkpoint (spill: %s)", (spill) => {
    const { scene, addPlayer, t, u } = setup("back")
    Object.defineProperty(scene, "usesBoard", { value: false })
    Object.assign(scene, { audioDirector: undefined })
    const guard = addPlayer(new Edno(scene, "guard"), 120, 100)
    guard.target = t
    guard.health = 1
    for (const hero of [guard, u]) {
        const start = hero.startCastingAbility.bind(hero)
        const mana: number[] = []
        vi.spyOn(hero, "startCastingAbility").mockImplementation(() => {
            mana.push(hero.mana)
            return start()
        })
        for (let i = 0; i < 200 && !mana.length; i++) hero.regenMana(100)
        expect(mana).toEqual([hero.maxMana])
        expect(hero.mana).toBe(0)
    }
    const aegis = guard.protection()!.shield
    const blessing = guard.shield - aegis
    expect(blessing).toBeGreaterThan(0)
    expect(LunaProtection.live.get(guard)?.amount).toBe(blessing)
    const elapsed = EDNO_AEGIS_DURATION_MS / 3
    scene.events.emit("update", elapsed, elapsed)
    guard.takeDamage(spill ? aegis + blessing / 2 : aegis / 2, t, "true")
    const left = spill ? blessing / 2 : blessing
    const saved = pendingCombat(guard, new Map(), elapsed)
    expect(saved.aegis?.shield).toBeCloseTo(spill ? 0 : aegis / 2)
    expect(saved.lunarShield).toBeCloseTo(left)
    expect(LunaProtection.live.get(guard)?.amount).toBeCloseTo(left)
    const restored = addPlayer(new Edno(scene, "restored"), 120, 100)
    restored.shield = guard.shield
    resumeCombat(restored, saved, new Map())
    expect(restored.protection()).toEqual(saved.aegis)
    expect(LunaProtection.live.get(restored)?.amount).toBeCloseTo(left)
    scene.events.emit("update", EDNO_AEGIS_DURATION_MS, EDNO_AEGIS_DURATION_MS - elapsed)
    for (const hero of [guard, restored]) {
        expect(hero.protection()).toBeUndefined()
        expect(hero.shield).toBeCloseTo(left)
        expect(LunaProtection.live.get(hero)?.amount).toBeCloseTo(left)
    }
})
it.each(["middle", "back"] as const)("resumes the %s basic shot exactly once after Luna dies", (stance) => {
    const live = setup(stance)
    live.addPlayer(new Luna(live.scene, "survivor"), 80, 150)
    live.u.landAttack()
    live.u.health = 0
    live.u.die()
    const saved = structuredClone(pendingCombat(live.u, new Map([[live.t, "target"]]), 0))
    expect(saved.lunarShots?.map(s => s.kind)).toEqual([stance === "middle" ? "arrow" : "orb"])
    const next = setup(stance)
    next.addPlayer(new Luna(next.scene, "survivor"), 80, 150)
    next.u.health = 0
    next.u.active = false
    const ids = new Map([[next.t, "target"]])
    const before = next.t.health
    const damage = vi.spyOn(next.t, "takeDamage")
    const onHit = vi.spyOn(next.u, "onHit")
    resumeCombat(next.u, saved, new Map([["target", next.t]]))
    expect(next.u.quiver?.snapshot(ids)).toEqual(saved.lunarShots)
    expect(damage).not.toHaveBeenCalled()
    next.scene.events.emit("update", 500, 500)
    next.resolveProjectiles()
    next.resolveProjectiles()
    expect(next.t.health).toBeLessThan(before)
    expect(damage).toHaveBeenCalledOnce()
    expect(onHit).toHaveBeenCalledExactlyOnceWith(next.t)
    expect(pendingCombat(next.u, ids, 500).lunarShots).toEqual([])
})
it.each([0, 500])("discards arcane arrows saved at %i ms when restoring an inactive Luna", (elapsed) => {
    const { u, t, scene } = setup("middle")
    u.landAttack()
    scene.events.emit("update", elapsed, elapsed)
    const saved = pendingCombat(u, new Map([[t, "target"]]), elapsed)
    expect(saved.lunarShots?.some(s => s.kind === "arcane" && (s.wait === 0) === (elapsed > 0))).toBe(true)
    const next = setup("middle")
    next.u.active = false
    next.u.health = 0
    resumeCombat(next.u, saved, new Map([["target", next.t]]))
    expect(next.u.quiver?.snapshot(new Map([[next.t, "target"]])).map(s => s.kind)).toEqual(["arrow"])
})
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
    const arena = setup("middle")
    const { u, t, scene, other, resolveProjectiles } = arena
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
    finishVolley(arena, state.lunarShots!.length)
})
it.each([10, 250, 500])("saves between guard removal and retarget at %i ms", (elapsed) => {
    const { u, t, scene, enemyTeam } = setup("middle")
    u.landAttack()
    scene.events.emit("update", 0, elapsed)
    const pending = u.quiver!.snapshot(new Map([[t, "guard"]])).filter((s) => s.kind === "arcane")
    expect(pending.length).toBeGreaterThan(0)
    t.active = false
    enemyTeam.remove(t)
    const state = JSON.parse(JSON.stringify(pendingCombat(u, new Map(), elapsed)))
    expect(state.lunarShots).toEqual(pending.map((s) => ({ ...s, target: null })))
    const next = setup("middle")
    next.t.setPosition(500, 500)
    vi.mocked(Phaser.Math.RND.frac).mockClear()
    resumeCombat(next.u, state, new Map([["other", next.other]]))
    expect(next.u.quiver!.snapshot(new Map([[next.other, "other"]]))).toEqual(pending.map((s) => ({ ...s, target: "other" })))
    expect(Phaser.Math.RND.frac).not.toHaveBeenCalled()
    finishVolley(next, pending.length)
})
it.each([0, duration / 2, duration - 1, duration])("resumes at %i ms without replaying the Eclipse", (elapsed) => {
    const live = eclipseArena()
    live.u.gainShield(20)
    const full = live.cast()
    live.u.takeDamage(full / 2, live.t, "true")
    live.advance(elapsed)
    const saved = structuredClone(pendingCombat(live.u, new Map(), live.clock.nowMs))
    const next = eclipseArena()
    next.advance(500)
    next.u.shield = live.u.shield
    const gain = vi.spyOn(next.u, "gainShield")
    const cast = vi.spyOn(next.u, "castAbility")
    const hit = vi.spyOn(next.t, "takeDamage")
    resumeCombat(next.u, saved, new Map())
    expect(next.u.eclipseShield.snapshot(next.clock.nowMs)).toEqual(saved.eclipseShields)
    for (const delta of [Math.max(0, duration - elapsed - 1), 1, duration]) {
        live.advance(delta)
        next.advance(delta)
        expect(next.u.shield).toBe(live.u.shield)
    }
    expect(next.u.shield).toBe(20)
    expect(gain).not.toHaveBeenCalled()
    expect(cast).not.toHaveBeenCalled()
    expect(hit).not.toHaveBeenCalled()
})
it("restores overlapping deadlines alongside permanent lunar protection and accepts legacy saves", () => {
    const a = eclipseArena()
    a.u.gainShield(18)
    LunaProtection.show(a.u, 18)
    a.cast()
    a.advance(duration / 2)
    const second = a.cast()
    const saved = pendingCombat(a.u, new Map(), a.clock.nowMs)
    const legacy = eclipseArena()
    legacy.u.shield = a.u.shield
    resumeCombat(legacy.u, { ...saved, eclipseShields: undefined }, new Map())
    legacy.advance(duration * 2)
    expect(legacy.u.shield).toBe(a.u.shield)
    resumeCombat(a.u, saved, new Map())
    a.advance(duration / 2)
    expect(a.u.shield).toBe(second + 18)
    a.advance(duration / 2)
    expect(a.u.shield).toBe(18)
    expect(LunaProtection.live.get(a.u)?.amount).toBe(18)
})
it("bounds the sum of restored layers by the saved lunar share and available shield", () => {
    const { u, advance, cast } = eclipseArena()
    cast()
    cast()
    const saved = pendingCombat(u, new Map(), 0)
    u.shield = 30
    resumeCombat(u, { ...saved, lunarShield: 12 }, new Map())
    expect(u.eclipseShield.snapshot(0)).toEqual([{ amount: 12, remainingMs: duration }])
    advance(duration)
    expect(u.shield).toBe(18)
    resumeCombat(u, saved, new Map())
    expect(u.eclipseShield.snapshot(duration)).toEqual([{ amount: 18, remainingMs: duration }])
    advance(duration)
    expect(u.shield).toBe(0)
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
it("does not replay an arcane hit consumed before the guard disappears", () => {
    const arena = setup("middle")
    const { u, t, scene, other, overlaps, resolveProjectiles } = arena
    u.landAttack()
    resolveProjectiles()
    scene.events.emit("update", 0, 500)
    const live = overlaps.filter((o) => !o.destroyed && o.group.contains(t) && o.projectile instanceof LunarArrow)
    expect(live.length).toBeGreaterThan(1)
    const before = t.health
    live[0].callback(live[0].projectile, t)
    expect(t.health).toBeLessThan(before)
    t.active = false
    const state = pendingCombat(u, new Map([[other, "other"]]), 500)
    scene.events.emit("gamestate")
    resumeCombat(u, state, new Map([["other", other]]))
    finishVolley(arena, live.length - 1)
})
it.each([0, 250, 500])("resumes after %i ms without additional rolls", (elapsed) => {
    const arena = setup("middle")
    const { u, t, scene } = arena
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
    finishVolley(arena, state.lunarShots.length - 1, false)
})
