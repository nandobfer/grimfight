import { afterEach, expect, vi } from "vitest"
import { EventBus } from "../../src/game/tools/EventBus"
import { LunarArrow } from "../../src/game/objects/Projectile/LunarArrow"
import { FxSprite } from "../../src/game/fx/FxSprite"
import { showDamageText } from "../../src/game/ui/DamageNumbers"
import Phaser from "phaser"
import { createCombatArena } from "./combatArena"
import { Luna } from "../../src/game/creature/classes/Luna"
import { CombatClock } from "../../src/game/systems/CombatClock"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"

vi.mock("phaser", async () => {
    const { createPhaserRuntimeStub } = await import("./phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    Object.assign(globalThis, { Phaser: runtime })
    return new Proxy({ default: runtime }, { get: (o, k) => Reflect.get(o, k) ?? runtime[k], has: () => true })
})
vi.mock("../../src/game/ui/DamageNumbers", () => ({ showDamageText: vi.fn() }))
afterEach(() => {
    EventBus.emit("gamestate", "idle")
})
export function setup(stance: "front" | "middle" | "back") {
    Object.assign(Phaser.Math.RND, { frac: vi.fn(() => 0.5) })
    const arena = createCombatArena(),
        { scene, addEnemy, addPlayer } = arena
    scene.events = new Phaser.Events.EventEmitter()
    Object.assign(scene, { combatClock: undefined })
    const u = new Luna(scene, "luna")
    u.stance = stance
    addPlayer(u, 100, 100)
    const t = addEnemy(MonsterRegistry.create("zombie", scene), 150, 100)
    const other = addEnemy(MonsterRegistry.create("zombie", scene), 80, 100)
    t.health = other.health = 10000
    u.target = t
    return { ...arena, u, t, other }
}

export function eclipseArena() {
    const arena = setup("front")
    const { scene, u } = arena
    const clock = (scene.combatClock = new CombatClock())
    const advance = (ms: number) => {
        clock.advance(ms)
        scene.events.emit("preupdate", clock.nowMs, ms)
        scene.events.emit("postupdate")
    }
    const cast = () => {
        const before = u.shield
        const start = u.startCastingAbility.bind(u)
        const trigger = vi.spyOn(u, "startCastingAbility").mockImplementation(() => {
            expect(u.mana).toBe(u.maxMana)
            return start()
        })
        for (let i = 0; i < 200 && !trigger.mock.calls.length; i++) u.regenMana(100)
        expect(trigger).toHaveBeenCalledOnce()
        trigger.mockRestore()
        expect(u.mana).toBe(0)
        return u.shield - before
    }
    return { ...arena, advance, clock, cast }
}

/** Integrate the live velocities to contact, independently of Luna's selected basic target. */
export function finishVolley(arena: ReturnType<typeof setup>, count: number, redirected = true) {
    const { scene, u, t, other, overlaps } = arena
    const [target, bystander] = redirected ? [other, t] : [t, other]
    const before = target.health,
        untouched = bystander.health
    const hits = vi.spyOn(target, "takeDamage")
    const created = vi.fn((obj: unknown) => obj)
    Object.assign(scene.add, { existing: created })
    vi.mocked(showDamageText).mockClear()
    const live = overlaps.filter((o) => !o.destroyed && o.projectile.active && o.group.contains(target))
    for (let i = 0; i < 150; i++) {
        scene.events.emit("update", i * 10, 10)
        for (const o of live) {
            const s = o.projectile
            if (!(s instanceof LunarArrow) || !s.active || s.wait) continue
            s.setPosition(s.x + s.body.velocity.x / 100, s.y + s.body.velocity.y / 100)
            if (Math.hypot(s.x - target.x, s.y - target.y) <= 5) {
                o.callback(s, target)
                o.callback(s, target)
            }
        }
        scene.events.emit("postupdate")
    }
    const holy = hits.mock.calls.filter((c) => c[5] === "Aljava Celestial")
    expect(holy).toHaveLength(count)
    expect(holy.every((c) => c[1] === u && c[2] === "holy" && c[0] > 0)).toBe(true)
    const total = count + (redirected ? 0 : 1)
    expect(hits).toHaveBeenCalledTimes(total)
    expect(target.health).toBeLessThan(before)
    expect(bystander.health).toBe(untouched)
    const numbers = vi.mocked(showDamageText).mock.calls.filter((c) => c[1] === target.x && c[2] === target.y)
    expect(numbers).toHaveLength(total)
    expect(numbers.every((c) => Number(c[3]) > 0)).toBe(true)
    const effects = created.mock.calls.map((c) => c[0]).filter((o): o is FxSprite => o instanceof FxSprite && o.sprite === "luna-impact")
    expect(new Set(effects).size).toBe(total)
    expect(effects.every((fx) => fx.x === target.x && fx.y === target.y)).toBe(true)
    expect(live.every((o) => !o.projectile.active && o.destroyed)).toBe(true)
}
