import { afterEach, describe, expect, it, vi } from "vitest"

const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return { runtime }
})
vi.mock("phaser", () => new Proxy({ __esModule: true }, {
    get: (target, key) => key === "default" ? phaser.runtime : key in target ? Reflect.get(target, key) : phaser.runtime[key],
    has: () => true,
}))

// Local Vitest module graph: boot with no Slime migration, including when already reverted.
vi.mock("../../src/game/creature/visual/CreatureVisualMigration", async importOriginal => {
    const actual = await importOriginal<typeof import("../../src/game/creature/visual/CreatureVisualMigration")>()
    const list = actual.RIG_ATLAS_MIGRATIONS as RigAtlasMigration[]
    const index = list.findIndex(entry => entry.name === "slime")
    if (index >= 0) list.splice(index, 1)
    return actual
})

import { Game } from "../../src/game/scenes/Game"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { creatureVisualChoice, RIG_ATLAS_MIGRATIONS, type RigAtlasMigration } from "../../src/game/creature/visual/CreatureVisualMigration"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { ProceduralCreatureVisualDefinition } from "../../src/game/creature/visual/ProceduralCreatureVisualDefinition"
import { migratedCreatureVisual } from "../../src/game/creature/visual/migratedCreatureVisual"
import { proceduralCreatureAttacking1ImpactFrame, proceduralCreatureAttacking2ImpactFrame } from "../../src/game/creature/visual/ProceduralCreatureLayout"
import { createCreatureScene } from "../support/creatureWorld"
import { permissive } from "../support/phaserRuntimeStub"

void Game
const original = CreatureVisualRegistry.get("slime")!
const list = RIG_ATLAS_MIGRATIONS as RigAtlasMigration[]
const fixture: RigAtlasMigration = { name: "slime", kind: "monster", legacy: "procedural" }
afterEach(() => {
    if (list.at(-1) === fixture) list.pop()
    CreatureVisualRegistry.register("slime", original)
    vi.restoreAllMocks()
})

it("boots the real monster registry without a Slime migration or atlas; the other rigs stay migrated", () => {
    expect(creatureVisualChoice("slime", new Set())).toBe("legacy")
    expect(original).toBeInstanceOf(ProceduralCreatureVisualDefinition)
    const keys = new Set<string>()
    const atlas = vi.fn()
    const graphics = permissive({ generateTexture: (key: string) => keys.add(key) })
    const scene = { load: permissive({ atlas }), textures: { exists: (key: string) => keys.has(key) }, add: { graphics: () => graphics } }
    MonsterRegistry.preloadVisuals(scene as unknown as Phaser.Scene)
    expect(keys.size).toBe(128)
    expect(atlas.mock.calls.map(([key]) => key)).not.toContain("slime")
    for (const entry of list.filter(entry => entry.kind === "monster")) expect(CreatureVisualRegistry.get(entry.name)).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
    const world = createCreatureScene()
    expect(MonsterRegistry.create("slime", world.scene).name).toBe("slime")
})

describe.each(["atlas", "procedural"])("%s Slime", mode => {
    it("preserves weighted rolls, subsequent draws and one hit per declared impact", () => {
        list.push(fixture)
        CreatureVisualRegistry.register("slime", migratedCreatureVisual("slime", new Set()))
        const onHitFx = vi.fn()
        const { scene, anims } = createCreatureScene({ state: "fighting", onHitFx })
        const visual = migratedCreatureVisual("slime", new Set(mode === "atlas" ? [] : ["slime"]))
        expect(visual).toBeInstanceOf(mode === "atlas" ? JsonAtlasCreatureVisualDefinition : ProceduralCreatureVisualDefinition)
        CreatureVisualRegistry.register("slime", visual)
        const slime = MonsterRegistry.create("slime", scene)
        const target = MonsterRegistry.create("zombie", scene)
        slime.refreshStats()
        target.refreshStats()
        target.setPosition(240, 180)
        const damage = vi.fn()
        target.on("damage-taken", damage)
        slime.target = target
        const play = vi.fn()
        Object.assign(slime, { anims: { get: () => null }, play })
        const variants = new Set<string>()
        const sequence = () => {
            let seed = 86
            return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
        }
        const draw = sequence(), reference = sequence()
        const pick = vi.spyOn(Phaser.Math.RND, "weightedPick").mockImplementation(values => values[Math.floor(draw() ** 2 * values.length)])
        for (let i = 1; i <= 12; i++) {
            const action = `attacking${1 + Math.floor(reference() ** 2 * 2)}`
            variants.add(action)
            slime.mana = target.mana = 0
            target.health = target.maxHealth
            const before = target.health
            let after = before
            slime.startAttack()
            expect(pick).toHaveBeenNthCalledWith(i, [1, 2])
            const key = `slime-${action}-${slime.facing}`
            expect(play.mock.calls.at(-1)?.[0].key).toBe(key)
            const impact = action === "attacking1" ? proceduralCreatureAttacking1ImpactFrame : proceduralCreatureAttacking2ImpactFrame
            for (let index = 1; index <= anims.get(key).frames.length; index++) {
                slime.emit("animationupdate", { key }, { index })
                const hits = index < impact ? i - 1 : i
                expect(damage).toHaveBeenCalledTimes(hits)
                expect(onHitFx).toHaveBeenCalledTimes(hits)
                if (index === impact) {
                    after = target.health
                    expect(after).toBeLessThan(before)
                    expect(damage).toHaveBeenLastCalledWith(expect.closeTo(before - after), slime)
                    expect(onHitFx).toHaveBeenLastCalledWith("normal", target.x, target.y, target)
                }
                expect(target.health).toBe(after)
            }
            slime.emit("animationcomplete")
            expect(target.health).toBe(after)
            expect(draw()).toBe(reference())
        }
        expect(pick).toHaveBeenCalledTimes(12)
        expect(variants).toEqual(new Set(["attacking1", "attacking2"]))
    })
})
