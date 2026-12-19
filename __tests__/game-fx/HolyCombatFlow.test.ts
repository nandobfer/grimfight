import { afterEach, expect, it, vi } from "vitest"
const phaser = await vi.hoisted(async () => {
    const runtime = (await import("../support/phaserRuntimeStub")).createPhaserRuntimeStub()
    vi.stubGlobal("Phaser", runtime)
    return runtime
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { default: phaser },
            {
                get: (target, key) => (key in target ? Reflect.get(target, key) : phaser[key]),
                has: () => true,
            },
        ),
)
import { createCombatArena } from "../support/combatArena"
import { fxTextures } from "../support/fxTextures"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { HolyHeal } from "../../src/game/fx/HolyHeal"
import { HolyTrait } from "../../src/game/systems/Traits/HolyTrait"
import { EventBus } from "../../src/game/tools/EventBus"

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

const resolution = fxTextures.get("holy_beam")!.customData.meta.resolution

function expectBlessingScale(fx: HolyHeal, scale: number) {
    expect(fx.scaleX * resolution).toBeCloseTo(scale, 10)
    expect(fx.scaleY * resolution).toBeCloseTo(scale, 10)
}

function setup() {
    const arena = createCombatArena()
    const { scene } = arena
    const enemy = arena.addEnemy(MonsterRegistry.create("skeleton", scene), 64, 0)
    const [melo, lala, other] = ["melo", "lalatina", "dranho"].map((name, i) => {
        const u = arena.addPlayer(CharacterRegistry.create(name, scene, name), i * 80, 20)
        u.health = (u.maxHealth * (3 - i)) / 4
        u.target = enemy
        return u
    })
    const init = vi.spyOn(HolyHeal.prototype, "initAnimation")
    return { arena, melo, lala, other, enemy, effects: init.mock.contexts as HolyHeal[], init }
}

it.each([0, 1, 2, 3])("prays once per available unit (%i), including self", (count) => {
    const { melo, lala, other, effects, init } = setup()
    const team = [melo, lala, other]
    team.forEach((u, i) => u.setActive(i < count))
    const calls = team.map((u) => vi.spyOn(u, "heal"))
    melo.castAbility()
    expect(effects.map((f) => [f.x, f.y])).toEqual(
        team
            .slice(0, count)
            .reverse()
            .map((u) => [u.x, u.y]),
    )
    effects.forEach((f) => {
        expectBlessingScale(f, 0.7)
        f.emit("animationstop")
    })
    calls.forEach((spy, i) => {
        expect(spy).toHaveBeenCalledTimes(Number(i < count))
        if (i < count) {
            expect(spy).toHaveBeenCalledWith(expect.any(Number), { healer: melo, source: melo.abilityName })
            expect(spy.mock.invocationCallOrder[0]).toBeLessThan(init.mock.invocationCallOrder[count - i - 1])
        }
    })
})

it("keeps stable ties, full health and a distant active summon, and requires a target", () => {
    const { melo, lala, other, arena, effects, enemy } = setup()
    for (const u of [melo, lala, other]) u.health = u.maxHealth
    const minion = MonsterRegistry.create("skeleton", arena.scene)
    arena.scene.playerTeam.minions.add(minion)
    minion.setPosition(600, 600).setActive(true)
    minion.refreshStats()
    minion.health = minion.maxHealth / 2
    melo.target = undefined
    melo.castAbility()
    expect(effects).toHaveLength(0)
    melo.target = enemy
    melo.castAbility()
    expect(effects.map((f) => f.x)).toEqual([minion.x, melo.x, lala.x])
})

it.each(["front", "middle", "back"])("Lalatina: %s vow", (placement) => {
    const { lala, other, effects, init } = setup()
    Object.defineProperty(lala, "aura", { value: { placement }, configurable: true })
    const spy = vi.spyOn(other, "heal")
    const initialHealth = other.health
    lala.castAbility()
    expect(effects).toHaveLength(Number(placement === "back"))
    expect(spy).toHaveBeenCalledTimes(effects.length)
    if (placement === "back") {
        expect(init).toHaveBeenCalledBefore(spy)
        const [amount, origin] = spy.mock.calls[0]
        expect(Number.isFinite(amount)).toBe(true)
        expect(amount).toBeGreaterThan(0)
        expect(origin).toMatchObject({ healer: lala, source: lala.abilityName })
        expect(effects[0]).toMatchObject({ x: other.x, y: other.y })
        expectBlessingScale(effects[0], 0.5)

        other.health = initialHealth
        const power = lala.abilityPower
        vi.spyOn(lala, "abilityPower", "get").mockReturnValue(power * 2)
        lala.castAbility()
        expect(spy).toHaveBeenCalledTimes(2)
        expect(spy.mock.calls[1][0]).toBeCloseTo(amount * 2)
        expect(effects).toHaveLength(2)
    }
})

it.each([...new HolyTrait([]).stages])("Holy stage %i: independent cast listener, reapply and release", (stage, values) => {
    const { melo, lala, effects, init } = setup()
    const trait = new HolyTrait(["melo", "lalatina"])
    trait.activeStage = stage
    trait.tryApply(melo)
    melo.emit("cast")
    expect(effects).toHaveLength(0)
    trait.activeComp.add(lala.name)
    trait.tryApply(melo)
    const heal = vi.spyOn(lala, "heal")
    const missing = lala.maxHealth - lala.health
    melo.emit("cast")
    expect(heal).toHaveBeenCalledWith(missing * values.healingFactor, { healer: melo, source: "Trait: Holy" })
    expect(effects).toHaveLength(1)
    expectBlessingScale(effects[0], 0.5)
    expect(heal).toHaveBeenCalledBefore(init)
    melo.startCastingAbility()
    expect(effects).toHaveLength(5)
    effects.slice(1, 4).forEach((fx) => expectBlessingScale(fx, 0.7))
    expectBlessingScale(effects[4], 0.5)
    expect(effects.filter((f) => f.x === lala.x)).toHaveLength(3)
    trait.removeFrom(melo)
    melo.emit("cast")
    expect(heal).toHaveBeenCalledTimes(3)
})

it("forwards a single holy attack through live overlap and ignores late callbacks", () => {
    const { arena, melo, enemy } = setup()
    const hit = vi.spyOn(melo, "onHit"),
        damage = vi.spyOn(enemy, "takeDamage")
    melo.landAttack()
    const [team, minions] = arena.overlaps
    enemy.setActive(false)
    team.callback(team.projectile, enemy)
    expect(damage).not.toHaveBeenCalled()
    enemy.setActive(true)
    minions.callback(team.projectile, enemy)
    team.callback(team.projectile, enemy)
    expect(hit).toHaveBeenCalledOnce()
    expect(damage).toHaveBeenCalledOnce()
    expect(damage.mock.calls[0][2]).toBe("holy")
    expect(arena.overlaps.every((o) => o.destroyed)).toBe(true)
})
