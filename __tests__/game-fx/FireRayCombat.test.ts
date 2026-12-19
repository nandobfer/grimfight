import { afterEach, expect, it, vi } from "vitest"
vi.mock("phaser", async () => {
    const runtime = (await import("../support/phaserRuntimeStub")).createPhaserRuntimeStub()
    Object.assign(globalThis, { Phaser: runtime })
    return new Proxy({ default: runtime }, { get: (o, k) => (k === "default" ? o.default : runtime[k]), has: () => true })
})
import { fireRayArena } from "../support/fireRayArena"
import { RNG } from "../../src/game/tools/RNG"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { calculateYueFireRayDamage, YUE_FIRE_RAY_DURATION_MS } from "../../src/game/creature/classes/YueFireRay"

afterEach(() => vi.restoreAllMocks())

it("still launches a Fireball for a basic attack", () => {
    const { yue, target, counters, overlaps } = fireRayArena()
    yue.target = target
    yue.landAttack()
    expect(counters).toHaveLength(0)
    expect(overlaps[0].projectile.constructor.name).toBe("Fireball")
})

it("keeps the selected victim, damage timing and single fire contact through retargeting", () => {
    const { scene, yue, target, addEnemy, hit, advance, counters, overlaps, render } = fireRayArena()
    const other = addEnemy(MonsterRegistry.create("skeleton", scene), 100, 40)
    const summon = MonsterRegistry.create("skeleton", scene)
    scene.enemyTeam.minions.add(summon)
    const pick = vi.spyOn(RNG, "pick").mockReturnValue(target)
    const contact = vi.spyOn(scene, "onHitFx")
    const crossing = vi.spyOn(other, "takeDamage")
    const damage = vi.spyOn(yue, "calculateDamage").mockImplementation((value) => ({ value, crit: true }))
    yue.castAbility(0.5)
    expect(pick).toHaveBeenCalledWith([target, other, summon])
    expect(yue.target).toBe(target)
    expect(counters[0]).toMatchObject({ duration: YUE_FIRE_RAY_DURATION_MS, ease: "Sine.easeInOut" })
    yue.target = other
    target.canBeTargeted = false
    target.x += 20
    advance(0.3)
    advance(1)
    expect(hit).not.toHaveBeenCalled()
    expect(pick).toHaveBeenCalledTimes(1)
    expect(overlaps).toHaveLength(0)
    counters[0].onComplete()
    expect(damage).toHaveBeenCalledTimes(1)
    expect(hit).toHaveBeenCalledTimes(1)
    expect(hit).toHaveBeenCalledWith(calculateYueFireRayDamage(yue.abilityPower, 0.5), yue, "fire", true, true, yue.abilityName)
    expect(contact).toHaveBeenCalledWith("fire", target.x, target.y, target)
    expect(crossing).not.toHaveBeenCalled()
    expect(yue.casting).toBe(false)
    render.emit("postrender")
})

it("skips casting without an eligible enemy", () => {
    const { target, yue, counters, sprites } = fireRayArena()
    target.canBeTargeted = false
    yue.castAbility()
    expect(yue.target).toBeUndefined()
    expect(counters).toHaveLength(0)
    expect(sprites).toHaveLength(0)
})

it.each(["target", "yue"] as const)("checks %s activity at completion, including revival", (key) => {
    for (const revived of [false, true]) {
        const arena = fireRayArena()
        arena.yue.castAbility()
        arena.advance(0.6)
        const pulse = arena.tweens.find(({ config }) => config.targets === arena.light)
        expect(pulse).toMatchObject({ stopped: false, removed: false })
        expect(arena.sprites.some((s) => s.visible && s.texture.key === "fx-fire-ray-segment")).toBe(true)
        expect(arena.lights.removeLight).not.toHaveBeenCalled()
        arena[key].active = false
        arena[key].emit("died")
        // There may be a render before the next counter update.
        expect(arena.sprites.every((s) => !s.visible)).toBe(true)
        expect(arena.lights.removeLight).toHaveBeenCalledExactlyOnceWith(arena.light)
        expect(pulse).toMatchObject({ stopped: true, removed: true })
        expect(arena.yue.casting).toBe(true)
        arena[key].active = revived
        arena.counters[0].onComplete()
        expect(arena.hit).toHaveBeenCalledTimes(Number(revived))
        arena.render.emit("postrender")
    }
})
