import { characterPortraitPath, CREATURE_RIG_CATALOG } from "../../src/game/creature/visual/CreatureRigCatalog"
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
import { Character } from "../../src/game/creature/character/Character"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { Fireball } from "../../src/game/objects/Projectile/Fireball"
import { createCombatArena } from "../support/combatArena"
import { committedAtlasJson } from "../support/creatureWorld"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"

const registered = CreatureVisualRegistry.get("banguela")!

afterEach(() => {
    CreatureVisualRegistry.register("banguela", registered)
    vi.restoreAllMocks()
})

describe("Banguela's rig combat visual", () => {
    it.each([
        { actions: ["attacking1", "attacking2", "attacking1"] },
    ])("plays $actions, one Fireball at each impact, without drawing gameplay random numbers", ({ actions }) => {
        const arena = createCombatArena()
        const { scene } = arena
        Object.assign(scene, { cache: { json: { get: committedAtlasJson } } })
        const warn = vi.spyOn(console, "warn")
        const banguela = arena.addPlayer(CharacterRegistry.create("banguela", scene, "banguela"))
        const anims = scene.anims as unknown as FakeAnimationManager
        const count = anims.createCalls
        arena.addPlayer(CharacterRegistry.create("banguela", scene, "second-banguela"))
        expect(anims.createCalls).toBe(count)

            expect(anims.exists(`banguela-attacking-${banguela.facing}`)).toBe(false)

        const target = arena.addEnemy(MonsterRegistry.create("skeleton", scene), 64, 0)
        banguela.target = target
        // Phaser.Math.RND also rolls the victory loot: the visual choice must not advance it.
        const random = [vi.spyOn(Phaser.Math.RND, "pick"), vi.spyOn(Phaser.Math.RND, "weightedPick")]
        const impacts = getJsonAtlasImpactFrames(committedAtlasJson("banguela-atlas-data") as JsonAtlasData)
        const fireballs = () => new Set(arena.overlaps.map(({ projectile }) => projectile).filter((projectile) => projectile instanceof Fireball))

        actions.forEach((action, attack) => {
            const impact = impacts.get(action)!
            expect(impact).toBeGreaterThan(1)
            banguela.attacking = false
            banguela.startAttack()
            const key = arena.lastPlay(banguela)!
            expect(key).toBe(`banguela-${action}-${banguela.facing}`)
            const frames = anims.get(key).frames
            for (let index = 1; index <= frames.length; index++) {
                banguela.emit("animationupdate", { key }, { index })
                expect(fireballs().size).toBe(attack + (index < impact ? 0 : 1))
            }
            banguela.emit("animationcomplete", { key })
        })
        for (const spy of random) expect(spy).not.toHaveBeenCalled()
        expect(warn.mock.calls.flat().join(" ")).not.toContain("Missing creature animation")
        // Each Fireball leaves Banguela's position.
        for (const fireball of fireballs()) {
            expect(fireball.owner).toBe(banguela)
            expect(fireball.damageType).toBe("normal")
            expect([fireball.scaleX, fireball.scaleY]).toEqual([0.65, 0.65])
        }
    })

})
