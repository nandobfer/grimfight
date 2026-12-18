import { CREATURE_RIG_CATALOG } from "../../src/game/creature/visual/CreatureRigCatalog"
import { afterEach, describe, expect, it, vi } from "vitest"

const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return runtime
})

vi.mock("phaser", () => new Proxy({ __esModule: true }, {
    get: (target, key) => key === "default" ? phaser : key in target ? Reflect.get(target, key) : phaser[key],
    has: () => true,
}))

import "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { Explosion } from "../../src/game/fx/Explosion"
import { Fireball } from "../../src/game/objects/Projectile/Fireball"
import { createCombatArena } from "../support/combatArena"
import { committedAtlasJson } from "../support/creatureWorld"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"

const registered = CreatureVisualRegistry.get("megumin")!

afterEach(() => {
    CreatureVisualRegistry.register("megumin", registered)
    vi.restoreAllMocks()
})

describe("Megumin's rig combat visual", () => {
    it.each([
        { actions: ["attacking1", "attacking2", "attacking1"] },
    ])("plays $actions, one Fireball at each impact, without drawing gameplay random numbers", ({ actions }) => {
        const arena = createCombatArena()
        const { scene } = arena
        Object.assign(scene, { cache: { json: { get: committedAtlasJson } } })
        const warn = vi.spyOn(console, "warn")
        const mage = arena.addPlayer(CharacterRegistry.create("megumin", scene, "mage"))
        const anims = scene.anims as unknown as FakeAnimationManager
        const count = anims.createCalls
        arena.addPlayer(CharacterRegistry.create("megumin", scene, "second-mage"))
        expect(anims.createCalls).toBe(count)

        const target = arena.addEnemy(MonsterRegistry.create("skeleton", scene), 64, 0)
        mage.target = target
        // Phaser.Math.RND also rolls the victory loot: the visual choice must not advance it.
        const random = [vi.spyOn(Phaser.Math.RND, "pick"), vi.spyOn(Phaser.Math.RND, "weightedPick")]
        const impacts = getJsonAtlasImpactFrames(committedAtlasJson("megumin-atlas-data") as JsonAtlasData)
        const fireballs = () => new Set(arena.overlaps.map(({ projectile }) => projectile).filter((projectile) => projectile instanceof Fireball))

        actions.forEach((action, attack) => {
            const impact = impacts.get(action)!
            expect(impact).toBeGreaterThan(1)
            mage.attacking = false
            mage.startAttack()
            const key = arena.lastPlay(mage)!
            expect(key).toBe(`megumin-${action}-${mage.facing}`)
            const frames = anims.get(key).frames
            for (let index = 1; index <= frames.length; index++) {
                mage.emit("animationupdate", { key }, { index })
                expect(fireballs().size).toBe(attack + (index < impact ? 0 : 1))
            }
            mage.emit("animationcomplete", { key })
        })
        for (const spy of random) expect(spy).not.toHaveBeenCalled()
        expect(warn.mock.calls.flat().join(" ")).not.toContain("Missing creature animation")

        const damage = vi.spyOn(target, "takeDamage")
        mage.castAbility()
        expect(damage).toHaveBeenCalledWith(expect.any(Number), mage, "fire", expect.any(Boolean), true, mage.abilityName)
        const explosion = arena.overlaps.find(({ projectile }) => projectile instanceof Explosion)?.projectile
        expect(explosion).toMatchObject({ x: target.x, y: target.y, target })
    })

})
