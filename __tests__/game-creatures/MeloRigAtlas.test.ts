import { creatureRig, characterPortraitPath, CREATURE_RIG_CATALOG } from "../../src/game/creature/visual/CreatureRigCatalog"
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
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import type { Creature } from "../../src/game/creature/Creature"
import { HolyHeal } from "../../src/game/fx/HolyHeal"
import { Holybolt } from "../../src/game/objects/Projectile/Holybolt"
import { MELO_KIT_PARTS, MELO_SKIN } from "../../assets-src/creatures/melo/melo.skin"
import { createCombatArena } from "../support/combatArena"
import { committedAtlasJson } from "../support/creatureWorld"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"

const registered = CreatureVisualRegistry.get("melo")!

afterEach(() => {
    CreatureVisualRegistry.register("melo", registered)
    vi.restoreAllMocks()
})

describe("Melo's rig atlas (GRI-67)", () => {
    it.each([
        { actions: ["attacking1", "attacking2", "attacking1"] },
    ])("plays $actions, one Holybolt at each impact, without drawing gameplay random numbers", ({ actions }) => {
        const arena = createCombatArena()
        const { scene } = arena
        Object.assign(scene, { cache: { json: { get: committedAtlasJson } } })
        const warn = vi.spyOn(console, "warn")
        const melo = arena.addPlayer(CharacterRegistry.create("melo", scene, "melo"))
        const anims = scene.anims as unknown as FakeAnimationManager
        const count = anims.createCalls
        arena.addPlayer(CharacterRegistry.create("melo", scene, "second-melo"))
        expect(anims.createCalls).toBe(count)

        const target = arena.addEnemy(MonsterRegistry.create("skeleton", scene), 64, 0)
        melo.target = target
        // Phaser.Math.RND also rolls the victory loot: the visual choice must not advance it.
        const random = [vi.spyOn(Phaser.Math.RND, "pick"), vi.spyOn(Phaser.Math.RND, "weightedPick")]
        const impacts = getJsonAtlasImpactFrames(committedAtlasJson("melo-atlas-data") as JsonAtlasData)
        const bolts = () => new Set(arena.overlaps.map(({ projectile }) => projectile).filter((projectile) => projectile instanceof Holybolt))

        actions.forEach((action, attack) => {
            const impact = impacts.get(action)!
            expect(impact).toBeGreaterThan(1)
            melo.attacking = false
            melo.startAttack()
            const key = arena.lastPlay(melo)!
            expect(key).toBe(`melo-${action}-${melo.facing}`)
            const frames = anims.get(key).frames
            for (let index = 1; index <= frames.length; index++) {
                melo.emit("animationupdate", { key }, { index })
                expect(bolts().size).toBe(attack + (index < impact ? 0 : 1))
            }
            melo.emit("animationcomplete", { key })
        })
        for (const spy of random) expect(spy).not.toHaveBeenCalled()
        expect(warn.mock.calls.flat().join(" ")).not.toContain("Missing creature animation")
    })

    it("Healing Prayer heals the three allies with the lowest health share, with a HolyHeal on each", () => {
        const arena = createCombatArena()
        const { scene } = arena
        Object.assign(scene, { cache: { json: { get: committedAtlasJson } } })
        const melo = arena.addPlayer(CharacterRegistry.create("melo", scene, "melo"))
        const allies = ["dranho", "iago", "chichi", "arthas"].map((name, index) => arena.addPlayer(CharacterRegistry.create(name, scene, name), 40 * (index + 1), 20 * index))
        melo.target = arena.addEnemy(MonsterRegistry.create("skeleton", scene), 64, 0)

        const shares = new Map<Creature, number>([[melo, 1], [allies[0], 0.9], [allies[1], 0.2], [allies[2], 0.6], [allies[3], 0.4]])
        for (const [unit, share] of shares) unit.health = unit.maxHealth * share
        const expected = [allies[1], allies[3], allies[2]]

        const heals = new Map<Creature, ReturnType<typeof vi.spyOn>>()
        for (const unit of shares.keys()) heals.set(unit, vi.spyOn(unit, "heal"))
        const fx: { x: number; y: number }[] = []
        vi.spyOn(HolyHeal.prototype, "initAnimation").mockImplementation(function (this: HolyHeal) {
            fx.push({ x: this.x, y: this.y })
        })

        const before = new Map([...shares.keys()].map((unit) => [unit, unit.health]))

        melo.castAbility()

        for (const [unit, spy] of heals) {
            if (expected.includes(unit)) {
                expect(spy).toHaveBeenCalledWith(expect.any(Number), { healer: melo, source: melo.abilityName })
                expect(unit.health, unit.name).toBeGreaterThan(before.get(unit)!)
                expect(unit.health, unit.name).toBeLessThanOrEqual(unit.maxHealth)
            } else {
                expect(spy).not.toHaveBeenCalled()
                expect(unit.health, unit.name).toBe(before.get(unit))
            }
        }
        expect(fx).toEqual(expected.map(({ x, y }) => ({ x, y })))
        expect(melo.casting).toBe(false)
    })

})

describe("Melo's equipment kit", () => {
    it("draws every kit slot in every view and never binds one to an effect, so no clip can drop or swap it", () => {
        const prefixes = { front: "f", back: "b", side: "s" } as const
        for (const [view, prefix] of Object.entries(prefixes) as [keyof typeof prefixes, string][]) {
            for (const slot of MELO_KIT_PARTS) {
                const id = `${prefix}-${slot}`
                const part = MELO_SKIN.parts.find((candidate) => candidate.id === id)
                expect(part, id).toMatchObject({ view, layer: "body" })
                expect(part?.effect, id).toBeUndefined()
                expect(MELO_SKIN.drawOrder[view], id).toContain(id)
            }
            // No weapon: the body is the kit plus both arms.
            const body = MELO_SKIN.parts.filter((part) => part.view === view && part.layer === "body").map((part) => part.id.slice(prefix.length + 1))
            expect(body.filter((slot) => !/^(upperarm|forearm|hand)-[lr]$/.test(slot)).sort()).toEqual([...MELO_KIT_PARTS].sort())
        }
    })
})
