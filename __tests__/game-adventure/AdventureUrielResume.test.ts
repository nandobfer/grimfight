import { solarArena } from "../support/solarArena"
import { expect, it, vi } from "vitest"
import { pendingCombat, resumeCombat } from "../../src/game/systems/Adventure/Expedition/AdventurePendingCombat"
import { validSolar, slamMs, sealPeriod } from "../../src/game/creature/classes/UrielRules"
import { installAnimationClock } from "../support/phaserAnimationClock"

function sweepArena() {
    const a = solarArena()
    const { hero, victim, scene } = a
    Object.assign(hero, { control: { local: () => true, clearLine: () => true } })
    victim.teleportTo(180, 120)
    Object.assign(victim.body!, { x: 172, y: 112, width: 16, height: 16 })
    let step!: (v: number) => void
    Object.assign(scene.tweens, {
        addCounter: (config: { onUpdate: (t: { getValue(): number }) => void }) => {
            step ??= (v) => config.onUpdate({ getValue: () => v })
            return { stop: vi.fn() }
        },
    })
    return { ...a, advance: (v: number) => step(v) }
}

it("resumes the first trail in its own direction while the return attack is starting", () => {
    const a = sweepArena(),
        b = sweepArena()
    const { hero, scene, victim } = a
    Object.assign(hero.control!, { beginAttack: () => () => hero.landAttack() })
    hero.facing = "right"
    hero.attackSpeed = 1.5
    const clock = installAnimationClock(
        hero,
        ["attacking1", "attacking2"].map((action) => {
            const key = `${hero.getAnimationTextureName()}-${action}-right`
            return { key, frames: scene.anims.get(key).frames.length }
        }),
    )
    hero.startAttack()
    for (let i = 0; i < 70 && hero.attacking; i++) clock.step(10)
    a.advance(0.94)
    expect(victim.health).toBeLessThan(victim.maxHealth)
    hero.startAttack()
    expect(clock.state.currentAnim?.key).toContain("attacking2")
    const saved = pendingCombat(hero, new Map([[victim, "target"]]), 0)
    const flip = vi.fn()
    const create = vi.mocked(b.scene.add.sprite).getMockImplementation()!
    vi.mocked(b.scene.add.sprite).mockImplementation((...args) => Object.assign(create(...args), { setFlipX: flip }))
    resumeCombat(b.hero, saved, new Map([["target", b.victim]]))
    expect(saved.cleaves?.[0].reversed).toBe(false)
    expect(flip).not.toHaveBeenCalledWith(true)
    b.advance(1)
    expect(b.damage).not.toHaveBeenCalled()
})

it("honors damage captured by a previous version for a pending slam and subsequent ticks", () => {
    const a = solarArena(),
        b = solarArena()
    a.fill()
    a.tick(slamMs - 1)
    const saved = pendingCombat(a.hero, new Map(), 0)
    Object.assign(saved.solar!.cast!, { holy: 125, damage: 25 })
    resumeCombat(b.hero, saved, new Map())
    const hp = b.victim.health
    b.tick(1)
    expect(hp - b.victim.health).toBeCloseTo(125)
    b.tick(sealPeriod)
    expect(b.damage.mock.calls.map((c) => c[0])).toEqual([125, 25])
    expect(b.victim.health).toBeLessThan(hp - 125)
})

it("keeps the original front plane for a legacy pending hit even when the expanded box reaches behind Uriel", () => {
    const a = sweepArena(), b = sweepArena()
    a.victim.teleportTo(144, 120)
    a.hero.landAttack()
    a.advance(0.01)
    const save = pendingCombat(a.hero, new Map([[a.victim, "target"]]), 0)
    // Older saves could contain a trail that had not yet reached the target.
    const sweep = save.cleaves![0]
    delete sweep.contactMs
    sweep.impacted = false
    const adjacent = b.enemy(), behind = b.enemy()
    for (const [unit, x, y] of [[b.victim,144,120],[adjacent,136,152],[behind,100,144]] as const) {
        unit.teleportTo(x,y)
        Object.assign(unit.body!, { x:x-8, y:y-8, width:16, height:16 })
    }
    expect(save.cleaves?.[0].bounds.minX).toBeLessThan(behind.body!.x + behind.body!.width)
    b.hero.teleportTo(90,120)
    resumeCombat(b.hero, save, new Map([["target", b.victim]]))
    b.advance(1)
    expect(b.victim.health).toBeLessThan(b.victim.maxHealth)
    expect(adjacent.health).toBeLessThan(adjacent.maxHealth)
    expect(behind.health).toBe(behind.maxHealth)
})

it("restores the fractional frame and lands on the slam pose with the wave", () => {
    const a = solarArena(), b = solarArena()
    a.fill()
    a.tick(slamMs - 10)
    const clock = installAnimationClock(b.hero, [{
        key: `${b.hero.getAnimationTextureName()}-casting-${b.hero.facing}`, frames: 7, frameRate: 8,
    }])
    resumeCombat(b.hero, pendingCombat(a.hero, new Map(), 0), new Map())
    const hp = b.victim.health
    const wave = () => b.sprites.find(s => s.texture.key === "fx-uriel-celestial-wrath")
    clock.step(9)
    b.tick(9)
    expect(clock.state.currentFrame?.index).toBe(4)
    expect(wave()).toBeUndefined()
    expect(b.victim.health).toBe(hp)
    clock.step(1)
    b.tick(1)
    expect(clock.state.currentFrame?.index).toBe(5)
    expect(wave()?.active).toBe(true)
    expect(b.victim.health).toBeLessThan(hp)
})

it.each([0.01, 0.99])("resumes the visual tail at %s without replaying the pose hit", (progress) => {
    const a = sweepArena(),
        b = sweepArena()
    a.hero.getAttackingAnimation()
    a.hero.landAttack()
    expect(a.victim.health).toBeLessThan(a.victim.maxHealth)
    a.advance(progress)
    const save = pendingCombat(a.hero, new Map([[a.victim, "target"]]), 0)
    expect(save.cleaves?.[0].impacted).toBe(true)
    const before = b.victim.health
    resumeCombat(b.hero, save, new Map([["target", b.victim]]))
    b.advance(1)
    expect(b.victim.health).toBe(before)
    expect(a.damage.mock.calls.length + b.damage.mock.calls.length).toBe(1)
    expect(b.hero.getAttackingAnimation()).toBe("attacking2")
})
it("resumes preparation and overlapping seals without replaying casts or past hits", () => {
    const a = solarArena()
    a.fill()
    a.tick(slamMs + 1250)
    a.fill()
    a.tick(123)
    const saved = pendingCombat(a.hero, new Map(), 0)
    expect(validSolar(saved.solar!, () => true)).toBe(true)
    expect(validSolar({ ...saved.solar!, heat: -1 }, () => true)).toBe(false)
    const b = solarArena(),
        cast = vi.fn()
    b.hero.on("cast", cast)
    resumeCombat(b.hero, saved, new Map())
    b.tick(slamMs - 124)
    expect(b.damage).not.toHaveBeenCalled()
    b.tick(1)
    expect(b.damage.mock.calls[0][2]).toBe("holy")
    b.tick(5000)
    expect(b.damage.mock.calls.filter((c) => c[5] === "Solo Consagrado")).toHaveLength(9)
    expect(cast).not.toHaveBeenCalled()
})
