import { it, expect, vi } from "vitest"
import { FakeScene, FakeSprite, FakeGroup } from "../support/fakePhaser"
import { RODOLFO_WATER_SPLASH_RADIUS as radius } from "../../src/game/creature/classes/RodolfoDestiny"
vi.mock("phaser", async () => (await import("../support/fakePhaser")).fakePhaserModule)
const { WaterOrb } = await import("../../src/game/objects/Projectile/WaterOrb")
const { RodolfoWaterSplashFx } = await import("../../src/game/fx/RodolfoWaterSplashFx")

it.each(["basic", "splash", "wall", "intercept"])("resolves exactly one first contact: %s", (mode) => {
    const scene = new FakeScene(),
        team = new FakeGroup()
    team.minions = new FakeGroup()
    const enemies = [0, radius - 1, radius, radius + 1].map((x) => ({ active: true, canBeTargeted: true, x, y: 0, takeDamage: vi.fn() }))
    enemies.forEach((e) => team.add(e))
    const owner = {
        x: 0,
        y: 0,
        onAttackLand: vi.fn((_type, _target, _damage, onContact: () => void) => onContact()),
        calculateDamage: (value: number) => ({ value, crit: false }),
        getEnemyTeam: () => team,
    }
    Object.assign(FakeSprite.prototype, {
        setDisplayOrigin() {
            return this
        },
    })
    Object.assign(scene, { onHitFx: vi.fn() })
    const shot = new WaterOrb(
        scene as never,
        0,
        0,
        owner as never,
        mode === "splash" ? { damage: 10, splashRadius: radius, splashDamage: 4, source: "water" } : {},
    ).fireAtAngle(0)
    if (mode === "wall") shot.onHitWall()
    if (mode === "intercept") shot.destroy()
    scene.world.overlap(team.minions, enemies[0])
    scene.world.overlap(team, enemies[1])
    expect(owner.onAttackLand).toHaveBeenCalledTimes(mode === "basic" ? 1 : 0)
    expect(enemies.map((e) => e.takeDamage.mock.calls.length)).toEqual(mode === "splash" ? [1, 1, 1, 0] : [0, 0, 0, 0])
    const splashes = scene.perRoundFx.getChildren().filter((o) => o instanceof RodolfoWaterSplashFx)
    expect(splashes).toHaveLength(["basic", "splash"].includes(mode) ? 1 : 0)
    scene.perRoundFx.clear(true, true)
    expect(scene.events.listenerCount("postupdate")).toBe(0)
    expect(scene.world.colliders).toHaveLength(0)
})
