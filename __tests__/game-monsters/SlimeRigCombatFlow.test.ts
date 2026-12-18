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

import { Game } from "../../src/game/scenes/Game"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { createCreatureScene } from "../support/creatureWorld"
import { permissive } from "../support/phaserRuntimeStub"

void Game
const original = CreatureVisualRegistry.get("slime")!
afterEach(() => {
    CreatureVisualRegistry.register("slime", original)
    vi.restoreAllMocks()
})

describe("Slime", () => {
    it("preserves weighted rolls, subsequent draws and one hit per declared impact", () => {
        const onHitFx = vi.fn()
        const { scene, anims } = createCreatureScene({ state: "fighting", onHitFx })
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
            const impact = slime.getAttackAnimationImpactFrame(action)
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
