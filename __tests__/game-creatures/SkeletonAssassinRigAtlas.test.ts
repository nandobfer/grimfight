import { afterEach, describe, expect, it, vi } from "vitest"

vi.mock("phaser", async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    Object.assign(globalThis, { Phaser: runtime })
    return new Proxy({ default: runtime }, { get: (_, key) => key === "default" ? runtime : runtime[key], has: () => true })
})

import { Game } from "../../src/game/scenes/Game"
import { Archer } from "../../src/game/creature/classes/Archer"
import { Necromancer } from "../../src/game/creature/classes/Necromancer"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { scaledMonsterBaseScale } from "../../src/game/creature/CreatureProfile"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { rigAtlasMigration } from "../../src/game/creature/visual/CreatureVisualMigration"
import { LPC_SPRITESHEET_IMPACT_FRAMES, lpcSpritesheetAnimation } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { migratedCreatureVisual } from "../../src/game/creature/visual/migratedCreatureVisual"
import { Summon } from "../../src/game/systems/Summon"
import { RNG } from "../../src/game/tools/RNG"
import { createCombatArena } from "../support/combatArena"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"

void Game
const name = "skeleton_assassin"
const original = CreatureVisualRegistry.get(name)!
const modes = rigAtlasMigration(name) ? ["atlas", "legacy"] : ["legacy"]
afterEach(() => {
    vi.restoreAllMocks()
    CreatureVisualRegistry.register(name, original)
})

describe.each(modes)("Skeleton Assassin: %s", mode => {
    function setup() {
        if (mode === "legacy" && rigAtlasMigration(name)) CreatureVisualRegistry.register(name, migratedCreatureVisual(name, new Set([name])))
        const arena = createCombatArena()
        const unit = arena.addEnemy(MonsterRegistry.create(name, arena.scene), 0, 0)
        const anims = arena.scene.anims as unknown as FakeAnimationManager
        expect(anims.exists(`${name}-casting-down`)).toBe(mode === "atlas")
        expect(CreatureVisualRegistry.get(name)?.textureKey).toBe(name)
        if (mode === "atlas") expect(CreatureVisualRegistry.get(name)?.initialFrame).toBe("idle_down_0")
        return { ...arena, unit, anims }
    }

    it("hits only the farthest enemy once, from the dash endpoint", () => {
        const { unit, scene, addPlayer, tweens } = setup()
        const dash = vi.spyOn(unit, "dashTo")
        unit.castAbility()
        expect(dash).not.toHaveBeenCalled()
        expect(unit.casting).toBe(false)
        const near = addPlayer(new Archer(scene, "near"), 80, 0)
        const far = addPlayer(new Archer(scene, "far"), 400, 0)
        const endpoint = { x: 350, y: 0 }
        vi.spyOn(far, "randomPointAround").mockReturnValue(endpoint)
        const miss = vi.spyOn(near, "takeDamage")
        const hit = vi.spyOn(far, "takeDamage")
        const fx = vi.spyOn(scene, "onHitFx")
        const initial = far.health
        unit.castAbility()
        expect(unit.target).toBe(far)
        expect(hit).not.toHaveBeenCalled()
        expect(far.health).toBe(initial)
        expect(fx).not.toHaveBeenCalled()
        const tween = tweens[tweens.length - 1].config
        expect(tween).toMatchObject(endpoint)
        Object.assign(unit, endpoint)
        ;(tween.onComplete as () => void)()
        expect(hit).toHaveBeenCalledExactlyOnceWith(expect.any(Number), unit, "normal", expect.any(Boolean), true, "Shadow Strike")
        expect(far.health).toBeLessThan(initial)
        expect(fx).toHaveBeenCalledExactlyOnceWith("normal", far.x, far.y, far)
        expect(miss).not.toHaveBeenCalled()
        expect(unit.target).toBe(far)
    })

    it("keeps the seeded weighted choices, subsequent loot draws and both impact frames", () => {
        const arena = setup()
        const { unit, scene } = arena
        unit.target = arena.addPlayer(new Archer(scene, "target"), 0, 100)
        let seed = 41
        const draw = () => (seed = (seed * 16807) % 2147483647)
        const loot = ["sword", "tear", "gloves"]
        vi.spyOn(Phaser.Math.RND, "pick").mockImplementation(values => values[draw() % values.length])
        const pick = vi.spyOn(Phaser.Math.RND, "weightedPick").mockImplementation(values => values[draw() % values.length])
        const hit = vi.spyOn(unit, "landAttack").mockImplementation(() => undefined)
        const sequence = []
        for (let i = 0; i < 6; i++) {
            unit.startAttack()
            const key = arena.lastPlay(unit)!
            const action = key.includes("attacking1") ? "attacking1" : "attacking2"
            sequence.push([action, RNG.pick(loot)])
            for (let index = 1; index <= lpcSpritesheetAnimation(action).usedFramesPerRow; index++) {
                unit.emit("animationupdate", { key }, { index })
                expect(hit).toHaveBeenCalledTimes(i + Number(index >= LPC_SPRITESHEET_IMPACT_FRAMES[action]))
            }
            unit.emit("animationcomplete")
        }
        expect(pick.mock.calls).toEqual(Array(6).fill([[1, 2]]))
        seed = 41
        expect(sequence).toEqual(Array.from({ length: 6 }, () => [`attacking${1 + draw() % 2}`, loot[draw() % loot.length]]))
    })

    it("shares the visual across bosses and both teams' summons, tinting Zairon's", () => {
        const { unit, scene, addPlayer, addEnemy, anims } = setup()
        expect(Skeleton.weightedList).toContain(name)
        const zairon = addPlayer(new Necromancer(scene, "zairon"), 300, 0)
        const necro = addEnemy(MonsterRegistry.create("skeleton_necromancer", scene), 100, 0)
        necro.target = zairon
        zairon.target = unit
        vi.spyOn(RNG, "weightedPick").mockReturnValue(name)
        const summon = Summon.summon.bind(Summon)
        const tint = vi.fn()
        const calls = vi.spyOn(Summon, "summon").mockImplementation((...args) => {
            const minion = summon(...args)
            if (args[1] === zairon) Object.assign(minion, { setTint: tint })
            return minion
        })
        let count = anims.createCalls
        const boss = MonsterRegistry.create(name, scene)
        boss.makeBoss(boss.calculateCR() * 4)
        expect(boss.baseScale).toBe(scaledMonsterBaseScale(unit.baseScale, 4))
        expect(anims.createCalls).toBe(count)
        for (const master of [zairon, necro, zairon, necro]) {
            master.castAbility()
            // The first summon also initializes MagicCircleFx.
            if (calls.mock.calls.length === 1) count = anims.createCalls
            expect(anims.createCalls).toBe(count)
            const minion = calls.mock.results[calls.mock.results.length - 1].value
            expect(minion.name).toBe(name)
            expect(master.team.minions.contains(minion)).toBe(true)
        }
        expect(calls).toHaveBeenCalledTimes(4)
        expect(tint.mock.calls).toEqual([[0x6645aa], [0x6645aa]])
    })
})
