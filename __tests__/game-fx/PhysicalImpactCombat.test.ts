import { expect, it, vi } from "vitest"

const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    return Object.assign(globalThis, { Phaser: createPhaserRuntimeStub() }).Phaser
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { __esModule: true },
            {
                get: (target, key) => (key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key]),
                has: () => true,
            },
        ),
)

import { createCombatArena } from "../support/combatArena"
import { Game } from "../../src/game/scenes/Game"
import { Zombie } from "../../src/game/creature/monsters/Zombie"
import { ArmoredSkeleton } from "../../src/game/creature/monsters/ArmoredSkeleton"
import { SkeletonArcher } from "../../src/game/creature/monsters/SkeletonArcher"
import { ParticleBurstPool } from "../../src/game/fx/ParticleBurstPool"
import { GRAPHICS_PROFILES } from "../../src/game/systems/Graphics/GraphicsQuality"

function arena() {
    const { scene, addPlayer, addEnemy } = createCombatArena()
    const attacker = addPlayer(new Zombie(scene))
    const marks: Phaser.GameObjects.Image[] = []
    scene.onHitFx = Game.prototype.onHitFx
    Object.assign(scene, {
        perRoundFx: { add: (mark: Phaser.GameObjects.Image) => marks.push(mark) },
    })
    const pool = new ParticleBurstPool(
        () => {
            throw Error("unexpected emitter")
        },
        () => GRAPHICS_PROFILES.normal,
    )
    scene.particleBursts = pool
    const burst = vi.spyOn(pool, "burst").mockReturnValue(0)
    return { scene, attacker, addEnemy, marks, burst }
}

it.each([Zombie, ArmoredSkeleton, SkeletonArcher])("dispatches by victim and keeps deaths independent of hit feedback: %s", (Unit) => {
    const { scene, attacker, addEnemy, marks, burst } = arena()
    const victim = addEnemy(new Unit(scene), 0, 0)
    addEnemy(new Zombie(scene), 50, 50)
    victim.armor = 0
    victim.shield = 15
    const health = victim.health
    for (const crit of [true, false]) victim.takeDamage(10, attacker, "normal", crit)
    expect(victim.health).toBe(health - 5)
    expect(burst).toHaveBeenCalledTimes(2)
    expect(burst).toHaveBeenCalledWith(Unit === Zombie ? "blood" : "bone", 0, 0, expect.any(Number))
    victim.takeDamage(victim.health + 1, attacker, "true")
    expect(burst).toHaveBeenCalledTimes(2)
    expect(marks).toHaveLength(Unit === Zombie ? 1 : 0)
    if (Unit === Zombie)
        expect(marks[0]).toMatchObject({
            x: 0,
            y: 10,
            depth: victim.depth - 1,
            state: scene.floor,
        })
    marks.forEach((mark) => mark.destroy())
    expect(victim.active).toBe(false)
})

it("keeps silent damage, blocked blows and absent victims silent", () => {
    const { scene, attacker, addEnemy, burst } = arena()
    const victim = addEnemy(new Zombie(scene))
    victim.armor = 100
    victim.takeDamage(5, attacker, "normal")
    for (const type of ["true", "dark", "heal", "block"] as const) scene.onHitFx(type, 0, 0, victim)
    scene.onHitFx("normal", 0, 0)
    expect(burst).not.toHaveBeenCalled()
})
