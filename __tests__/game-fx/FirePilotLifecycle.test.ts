import { expect, it, vi } from "vitest"
import { FakeEmitter, FakeGroup, FakeScene } from "../support/fakePhaser"
import { FakeAnimationManager } from "../support/fakeAnimationManager"
import { fxTextures } from "../support/fxTextures"
import { EXPLOSION_WINDOW_MS } from "../../src/game/fx/ExplosionDamageWindow"
import { fireballBounds } from "../../src/game/fx/FireCombatGeometry"
vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
vi.mock("../../src/game/tools/EventBus", async () => ({ EventBus: new (await import("../support/fakePhaser")).FakeEmitter() }))
const { Explosion } = await import("../../src/game/fx/Explosion")
const { Fireball } = await import("../../src/game/objects/Projectile/Fireball")
const { EventBus } = await import("../../src/game/tools/EventBus")

function setup() {
    const scene = new FakeScene()
    Object.assign(scene, { textures: fxTextures, anims: new FakeAnimationManager(), onHitFx: vi.fn() })
    const team = Object.assign(new FakeGroup(), { minions: new FakeGroup() })
    const unit = () => Object.assign(new FakeEmitter(), { team, active: true, scene, x: 40, y: 100, takeDamage: vi.fn() })
    const primary = unit(),
        caster = Object.assign(unit(), {
            calculateDamage: (value: number) => ({ value, crit: false }),
            getEnemyTeam: () => team,
            abilityName: "Explosion",
        })
    const baseline = scene.snapshot()
    const cast = () => new Explosion(caster as never, primary as never, 37)
    return { caster, cast, scene, primary, team, unit, baseline }
}
it("keeps a summon-centered explosion within the summon subgroup even after the caster dies", () => {
    const { caster, primary, scene, team, unit, cast, baseline } = setup()
    Object.assign(primary, { team: team.minions })
    const fx = cast(), sibling = unit(), owner = unit()
    caster.active = false
    expect(scene.snapshot().colliders).toBe(1)
    scene.world.overlap(team, owner)
    scene.world.overlap(team.minions, primary)
    scene.world.overlap(team.minions, sibling)
    expect(primary.takeDamage).not.toHaveBeenCalled()
    expect(owner.takeDamage).not.toHaveBeenCalled()
    expect(sibling.takeDamage).toHaveBeenCalledTimes(1)
    fx.destroy()
    expect(scene.snapshot()).toEqual(baseline)
})

it.each(["stop", "idle", "early completion", "smoke"])("releases both groups, light and tweens on %s", (mode) => {
    const { cast, scene, primary, team, unit, baseline } = setup(),
        other = unit(),
        late = unit(),
        fx = cast()
    const step = (delta: number) => {
        scene.frame(delta)
        fx.preUpdate(0, delta)
    }
    scene.world.overlap(team, primary)
    scene.world.overlap(team.minions, other)
    scene.world.overlap(team, other)
    expect(primary.takeDamage).not.toHaveBeenCalled()
    expect(other.takeDamage).toHaveBeenCalledTimes(1)
    if (mode === "idle") EventBus.emit("gamestate", "idle")
    else if (mode === "stop") fx.emit("animationstop")
    else {
        if (mode === "early completion") fx.emit("animationcomplete")
        step(EXPLOSION_WINDOW_MS / 2)
        step(0)
        scene.setGameSpeed(2)
        step(EXPLOSION_WINDOW_MS / 4 - 1)
        expect(scene.snapshot().colliders).toBe(2)
        scene.world.overlap(team, late)
        expect(late.takeDamage).toHaveBeenCalledTimes(1)
        step(1)
        expect(scene.snapshot().colliders).toBe(2)
        step(1)
        expect(scene.snapshot().colliders).toBe(0)
        if (mode === "smoke") {
            expect(fx.active).toBe(true)
            fx.emit("animationcomplete")
        }
    }
    expect(fx.active).toBe(false)
    expect(scene.snapshot()).toEqual(baseline)
})
it.each([undefined, 0.65])("keeps world dimensions at visual scale %s", (scale) => {
    const { scene, caster } = setup()
    const size = vi.spyOn(Fireball.prototype, "setSize")
    try {
        const shot = new Fireball(scene as never, 0, 0, caster as never, scale)
        const [width, height] = size.mock.calls.at(-1)!
        expect(shot.scaleX).toBe((scale ?? 1) / fxTextures.get(shot.sprite)!.customData.meta.resolution)
        expect(width * shot.scaleX).toBeCloseTo(fireballBounds.width, 8)
        expect(height * shot.scaleY).toBeCloseTo(fireballBounds.height, 8)
        shot.destroy()
    } finally {
        size.mockRestore()
    }
})
it.each([0, Math.PI / 2, -Math.PI / 2, Math.PI, Math.PI / 4])("tracks velocity after firing at %d and releases on wall", (angle) => {
    const { scene, caster, baseline } = setup()
    const shot = new Fireball(scene as never, 0, 0, caster as never)
    expect(shot.visible).toBe(false)
    shot.fireAtAngle(angle)
    expect(shot.body!.velocity.x).toBeCloseTo(Math.cos(angle) * shot.speed)
    expect(shot.body!.velocity.y).toBeCloseTo(Math.sin(angle) * shot.speed)
    shot.body!.velocity.x = -20
    shot.body!.velocity.y = 80
    shot.preUpdate(0, 16)
    expect(shot.rotation).toBeCloseTo(Math.atan2(80, -20))
    shot.onHitWall()
    expect(scene.snapshot()).toEqual(baseline)
})
