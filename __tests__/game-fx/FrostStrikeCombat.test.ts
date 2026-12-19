import { afterEach, expect, it, vi } from "vitest"
import { FakeEmitter, FakeGroup, FakeScene } from "../support/fakePhaser"
import { RNG } from "../../src/game/tools/RNG"

vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
vi.mock("../../src/game/creature/character/AlternatingAttackCharacter", () => ({ AlternatingAttackCharacter: class {} }))
const { Arthas } = await import("../../src/game/creature/classes/Arthas")
const { FrostStrike } = await import("../../src/game/fx/FrostStrike")
const { IceSpike } = await import("../../src/game/fx/IceSpike")
const { EventBus } = await import("../../src/game/tools/EventBus")

afterEach(() => {
    EventBus.emit("gamestate", "idle")
    vi.restoreAllMocks()
})

function setup() {
    const scene = new FakeScene()
    const team = Object.assign(new FakeGroup(), { minions: new FakeGroup() })
    const unit = (x: number) =>
        Object.assign(new FakeEmitter(), {
            scene,
            team,
            x,
            y: 100,
            active: true,
            displayWidth: 70,
            displayHeight: 80,
            scaleX: 1.2,
            scaleY: 0.8,
            takeDamage: vi.fn(),
        })
    const target = unit(30),
        other = unit(70)
    const hero = Object.assign(new FakeEmitter(), {
        scene,
        target,
        castsCount: 0,
        attackDamage: 17,
        abilityPower: 8,
        abilityName: "Frost Strike",
        calculateDamage: vi.fn((value: number) => ({ value, crit: true })),
    })
    const cast = () => Arthas.prototype.castAbility.call(hero as never)
    const cuts = () => [...scene.displayList].filter((s): s is InstanceType<typeof FrostStrike> => s instanceof FrostStrike)
    return { scene, team, target, other, hero, cast, cuts }
}

it("keeps the released cut but cancels the second cut permanently on freeze", () => {
    const { scene, hero, cast, cuts } = setup()
    cast()
    hero.emit("frozen")
    scene.frame(500)
    expect(cuts()).toHaveLength(1)
})

it("uses the current target at dispatch and independent hit sets across cuts", () => {
    const { scene, team, target, other, hero, cast, cuts } = setup()
    cast()
    hero.target = other
    scene.frame(499)
    expect(cuts()).toHaveLength(1)
    scene.world.overlap(team, target)
    scene.world.overlap(team.minions, target)
    expect(target.takeDamage).toHaveBeenCalledTimes(1)
    scene.frame(1)
    expect(cuts().map((c) => c.x)).toEqual([target.x, other.x])
    scene.world.overlap(team, target)
    expect(target.takeDamage).toHaveBeenCalledTimes(2)
    expect(target.takeDamage).toHaveBeenCalledWith(hero.calculateDamage.mock.calls[0][0], hero, "cold", true, true, hero.abilityName)
    cast()
    expect(cuts()).toHaveLength(3)
    other.active = false
    scene.world.overlap(team.minions, other)
    expect(other.takeDamage).not.toHaveBeenCalled()
    other.active = true
    scene.world.overlap(team.minions, other)
    scene.world.overlap(team, other)
    expect(other.takeDamage).toHaveBeenCalledTimes(3)
})

it("preserves repeated picks and immediate per-pick damage without spike overlaps", () => {
    const { scene, team, target, other, hero, cast } = setup()
    hero.castsCount = 2
    const children = vi.spyOn(team, "getChildren").mockReturnValue([target, other])
    vi.spyOn(RNG, "pick").mockReturnValueOnce(other).mockReturnValue(target)
    cast()
    expect(children).toHaveBeenCalledWith(true, true)
    expect(hero.castsCount).toBe(0)
    expect(scene.snapshot().colliders).toBe(0)
    expect(target.takeDamage).toHaveBeenCalledTimes(2)
    expect(other.takeDamage).toHaveBeenCalledTimes(1)
    const spikes = [...scene.displayList].filter((s): s is InstanceType<typeof IceSpike> => s instanceof IceSpike)
    expect(spikes.map((s) => s.x)).toEqual([other.x, target.x, target.x])
    for (const s of spikes) {
        expect(s.rotation).toBe(-Math.PI / 2)
        expect(s.scaleX * s.width).toBeCloseTo(target.displayWidth * target.scaleX * 1.05)
        expect(s.scaleY * s.height).toBeCloseTo(target.displayHeight * target.scaleY * 1.15)
    }
})

it.each([0, Math.PI / 4, Math.PI / 2, -0.51777])("keeps the measured Arcade square at rotation %d", (angle) => {
    const { hero, target } = setup()
    vi.spyOn(Phaser.Math, "FloatBetween").mockReturnValue(angle)
    const size = vi.spyOn(FrostStrike.prototype, "setSize")
    const offset = vi.spyOn(FrostStrike.prototype, "setOffset")
    // The fake renderer does not calculate Phaser's origin from the texture.
    vi.spyOn(FrostStrike.prototype, "setOrigin").mockImplementation(function (this: InstanceType<typeof FrostStrike>) {
        Object.assign(this, { displayOriginX: 96, displayOriginY: 96 })
        return this
    })
    for (const [scale, side, id] of [
        [0.5, 96, "froststrike"],
        [1.4, 268.8, "froststrike-wide"],
    ] as const) {
        const fx = new FrostStrike(hero as never, target as never, 17, scale)
        expect(fx.sprite).toBe(`fx-${id}`)
        expect(fx.rotation).toBe(angle)
        const [w, h] = size.mock.calls.at(-1)!
        const [dx, dy] = offset.mock.calls.at(-1)!
        expect(w * fx.scaleX).toBeCloseTo(side)
        expect(h * fx.scaleY).toBeCloseTo(side)
        expect((dx - fx.displayOriginX) * fx.scaleX).toBeCloseTo(-side / 2)
        expect((dy - fx.displayOriginY) * fx.scaleY).toBeCloseTo(-side / 2)
    }
})
