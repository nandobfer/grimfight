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
import { migratedCreatureVisual } from "../../src/game/creature/visual/migratedCreatureVisual"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { LPC_SPELLCASTER_ATTACK } from "../../src/game/creature/visual/LpcSpellcasterLayout"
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

describe("Megumin's rig and legacy combat visuals", () => {
    it.each([
        { legacy: false, variant: 1, action: "attacking1" },
        { legacy: false, variant: 2, action: "attacking2" },
        { legacy: true, variant: 1, action: "attacking" },
    ])("releases one Fireball at the impact of $action", ({ legacy, variant, action }) => {
        CreatureVisualRegistry.register("megumin", migratedCreatureVisual("megumin", new Set(legacy ? ["megumin"] : [])))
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
        vi.spyOn(Phaser.Math.RND, "weightedPick").mockReturnValue(variant)
        const impact = legacy
            ? LPC_SPELLCASTER_ATTACK.impactFrame
            : getJsonAtlasImpactFrames(committedAtlasJson("megumin-atlas-data") as JsonAtlasData).get(action)!
        mage.startAttack()
        const key = arena.lastPlay(mage)!
        expect(key).toBe(`megumin-${action}-${mage.facing}`)
        const frames = anims.get(key).frames
        const fireballs = () => new Set(arena.overlaps.map(({ projectile }) => projectile).filter((projectile) => projectile instanceof Fireball))

        for (let index = 1; index <= frames.length; index++) {
            mage.emit("animationupdate", { key }, { index })
            expect(fireballs().size).toBe(index < impact ? 0 : 1)
        }
        mage.emit("animationcomplete", { key })
        expect(warn.mock.calls.flat().join(" ")).not.toContain("Missing creature animation")

        const damage = vi.spyOn(target, "takeDamage")
        mage.castAbility()
        expect(damage).toHaveBeenCalledWith(expect.any(Number), mage, "fire", expect.any(Boolean), true, mage.abilityName)
        const explosion = arena.overlaps.find(({ projectile }) => projectile instanceof Explosion)?.projectile
        expect(explosion).toMatchObject({ x: target.x, y: target.y, target })
    })

    it.each([undefined, { animations: { attacking1_down: ["missing-frame"] }, frames: {} }])(
        "fails explicitly when the atlas cache is missing or malformed (%j)",
        (data) => {
            const { scene } = createCombatArena()
            Object.assign(scene, { cache: { json: { get: () => data } } })
            expect(() => CharacterRegistry.create("megumin", scene, "invalid-atlas")).toThrow(/Atlas animation/)
        },
    )
})
