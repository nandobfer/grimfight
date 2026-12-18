import { afterEach, describe, expect, it, vi } from "vitest"

const runtime = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const stub = createPhaserRuntimeStub()
    Object.assign(globalThis, { Phaser: stub })
    return stub
})
vi.mock(
    "phaser",
    () =>
        new Proxy(
            { __esModule: true },
            {
                get: (obj, key) => (key === "default" ? runtime : key in obj ? Reflect.get(obj, key) : runtime[key]),
                has: () => true,
            }
        )
)

// Record the actual boundary between Rodolfo and his projectiles/FX, before physics or timers.
const fx = vi.hoisted(() => {
    const fire = vi.fn()
    const projectile = () =>
        vi.fn(function () {
            return { fire }
        })
    return { water: projectile(), drill: projectile(), chain: vi.fn(), nuke: vi.fn(), fire }
})
vi.mock("../../src/game/objects/Projectile/WaterOrb", () => ({ WaterOrb: fx.water }))
vi.mock("../../src/game/objects/Projectile/EarthDrill", () => ({ EarthDrill: fx.drill }))
vi.mock("../../src/game/fx/RodolfoChainLightningFx", () => ({ RodolfoChainLightningFx: fx.chain }))
vi.mock("../../src/game/fx/RodolfoNukeFx", () => ({ RodolfoNukeFx: fx.nuke }))

import "../../src/game/scenes/Game"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { RODOLFO_OUTCOMES, RODOLFO_OUTCOME_BANDS } from "../../src/game/creature/classes/RodolfoDestiny"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { characterPortraitPath } from "../../src/game/creature/visual/CreatureVisualMigration"
import { rigAtlasVisualOrSvg } from "../../src/game/creature/visual/migratedCreatureVisual"
import { SVG_SPRITESHEET_IMPACT_FRAMES } from "../../src/game/creature/visual/SvgSpritesheetLayout"
import { createCombatArena } from "../support/combatArena"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"

const registered = CreatureVisualRegistry.get("rodolfo")!
afterEach(() => {
    CreatureVisualRegistry.register("rodolfo", registered)
    vi.restoreAllMocks()
    vi.clearAllMocks()
})

function setup(legacy: boolean) {
    const choice = new Set(legacy ? ["rodolfo"] : [])
    CreatureVisualRegistry.register("rodolfo", rigAtlasVisualOrSvg("rodolfo", choice))
    expect(characterPortraitPath("rodolfo", choice)).toBe(`portraits/rodolfo${legacy ? "" : "-rig"}.webp`)
    const arena = createCombatArena()
    const { scene } = arena
    const unit = arena.addPlayer(CharacterRegistry.create("rodolfo", scene, "caster"), 12, 48)
    const anims = scene.anims as unknown as FakeAnimationManager
    const count = anims.createCalls
    arena.addPlayer(CharacterRegistry.create("rodolfo", scene, "second"), 100, 50)
    expect(anims.createCalls).toBe(count)
    const target = arena.addEnemy(MonsterRegistry.create("skeleton", scene), 66, 48)
    unit.target = target
    return { arena, unit, target, scene, anims }
}

describe.each([false, true])("Rodolfo (legacy: %s)", (legacy) => {
    it("preserves each weighted draw, subsequent loot and one Water Orb per SVG impact", () => {
        const { unit, target, anims, arena } = setup(legacy)
        // Independent reference stream: one weighted choice, then one loot draw per strike.
        function stream() {
            let seed = 83
            return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
        }
        const draw = stream(),
            reference = stream()
        const pick = vi.spyOn(Phaser.Math.RND, "weightedPick").mockImplementation((values) => values[Math.floor(draw() ** 2 * values.length)])
        const seen = new Set<string>()
        for (let i = 0; i < 10; i++) {
            const action = reference() ** 2 < 0.5 ? "attacking1" : "attacking2"
            seen.add(action)
            unit.attacking = false
            unit.startAttack()
            expect(pick).toHaveBeenNthCalledWith(i + 1, [1, 2])
            const key = arena.lastPlay(unit)!
            expect(key).toBe(`rodolfo-${action}-${unit.facing}`)
            const impact = SVG_SPRITESHEET_IMPACT_FRAMES[action]
            for (let index = 1; index <= anims.get(key).frames.length; index++) {
                unit.emit("animationupdate", { key }, { index })
                expect(fx.fire).toHaveBeenCalledTimes(i + Number(index >= impact))
            }
            unit.emit("animationcomplete", { key })
            expect(fx.fire.mock.lastCall?.[0]).toBe(target)
            expect(draw()).toBe(reference())
        }
        expect(seen.size).toBe(2)
        expect(pick).toHaveBeenCalledTimes(10)
    })

    it.each(RODOLFO_OUTCOMES)("starts the seven-frame cast and immediately executes %s", (outcome) => {
        const { unit, target, anims, scene, arena } = setup(legacy)
        const next = arena.addEnemy(MonsterRegistry.create("skeleton", scene), 76, 48)
        const play = vi.spyOn(unit, "play")
        const roll = vi.spyOn(unit, "rollDestiny").mockReturnValue(RODOLFO_OUTCOME_BANDS[outcome].min)
        expect(unit.castAbility()).not.toBe(false)
        const key = `rodolfo-casting-${unit.facing}`
        expect(play).toHaveBeenCalledWith({ key, frameRate: 14, repeat: 0 }, true)
        const frames = anims.get(key).frames
        expect(frames).toHaveLength(7)
        expect(typeof frames[0].textureFrame).toBe(legacy ? "number" : "string")
        expect(play.mock.invocationCallOrder[0]).toBeLessThan(roll.mock.invocationCallOrder[0])
        expect(unit.casting).toBe(false)
        expect(fx[outcome]).toHaveBeenCalledTimes(1)
        const args = fx[outcome].mock.calls[0] as unknown[]
        if (outcome === "water" || outcome === "drill") {
            expect(args[0]).toBe(scene)
            expect(args.slice(1, 3)).toEqual([unit.x, unit.y - 12])
            expect(args[3]).toBe(unit)
            expect(fx.fire.mock.lastCall?.[0]).toBe(target)
        } else {
            expect(args[0]).toBe(unit)
            if (outcome === "chain") {
                const targets = args[1] as unknown[]
                expect(targets[0]).toBe(target)
                expect(targets[1]).toBe(next)
            } else expect(args.slice(1, 3)).toEqual([target.x, target.y])
        }
    })
    it("does not start a spell without a valid target", () => {
        const { unit, target } = setup(legacy)
        target.active = false
        const roll = vi.spyOn(unit, "rollDestiny")
        expect(unit.castAbility()).toBe(false)
        expect(roll).not.toHaveBeenCalled()
    })
})
