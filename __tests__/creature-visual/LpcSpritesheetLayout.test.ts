import { describe, expect, it, vi } from "vitest"

// The legacy LPC layout is now a shared module (game, preview, exporter). Creatures built on it must
// keep exactly the rows, frame counts, rates and impact frames they had before.
const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return { runtime }
})

vi.mock("phaser", () => {
    const runtime = phaser.runtime
    return new Proxy(
        { __esModule: true },
        {
            get: (target, key) => (key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key]),
            has: () => true,
        }
    )
})

import { Game } from "../../src/game/scenes/Game"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { Archer } from "../../src/game/creature/classes/Archer"
import * as animator from "../../src/game/creature/components/CreatureAnimator"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { SpritesheetCreatureVisualDefinition as Sheet } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import {
    LPC_SPRITESHEET_ANIMATIONS,
    LPC_SHOOT_ATTACK_ROWS,
    LPC_SPRITESHEET_DEFAULT_IMPACT_FRAME,
    LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW,
    lpcSpritesheetCycleSeconds,
    lpcSpritesheetFrameRate,
    lpcSpritesheetImpactFraction,
} from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { createCreatureScene } from "../support/creatureWorld"

void Game

const directions = ["up", "left", "down", "right"] as const

describe("LPC spritesheet layout", () => {
    it.each(["skeleton_archer", "demonic", "laherce"])("%s applies the shared shot contract exactly once", name => {
        const original = CreatureVisualRegistry.get(name)!
        const extract = vi.spyOn(animator, "extractLpcShootAnimations")
        try {
            CreatureVisualRegistry.register(name, name === "laherce" ? Sheet.character(name) : Sheet.monster(name))
            const { scene, anims } = createCreatureScene()
            const unit = name === "laherce" ? new Archer(scene, name) : MonsterRegistry.create(name, scene)
            expect(extract).toHaveBeenCalledOnce()
            expect(extract.mock.calls[0][0]).toBe(unit)
            for (const [action, row] of Object.entries(LPC_SHOOT_ATTACK_ROWS)) {
                expect(unit.getAttackAnimationImpactFrame(action)).toBe(row.impactFrame)
                directions.forEach((direction, i) => {
                    const clip = anims.get(creatureAnimationKey(name, action, direction))
                    const start = row.startingFrame + i * LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW
                    expect(clip.frames.map(f => Number(f.textureFrame))).toEqual(Array.from({ length: row.usedFramesPerRow }, (_, j) => start + j))
                    expect(clip.frameRate).toBe(lpcSpritesheetFrameRate(row.usedFramesPerRow))
                })
            }
        } finally {
            extract.mockRestore()
            CreatureVisualRegistry.register(name, original)
        }
    })

    it("drives the rows a default LPC monster plays, direction after direction", ({ onTestFinished }) => {
        const original = CreatureVisualRegistry.get("armored_skeleton")!
        onTestFinished(() => CreatureVisualRegistry.register("armored_skeleton", original))
        CreatureVisualRegistry.register("armored_skeleton", Sheet.monster("armored_skeleton"))
        const { scene, anims } = createCreatureScene()
        const skeleton = MonsterRegistry.create("armored_skeleton", scene)

        for (const animation of LPC_SPRITESHEET_ANIMATIONS) {
            directions.forEach((direction, row) => {
                const played = anims.get(creatureAnimationKey("armored_skeleton", animation.key, direction))
                const start = animation.startingFrame + row * LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW
                expect(played.frames.map((frame) => Number(frame.textureFrame))).toEqual(Array.from({ length: animation.usedFramesPerRow }, (_, index) => start + index))
                expect(played.frameRate).toBe(lpcSpritesheetFrameRate(animation.usedFramesPerRow))
            })
        }
        expect(skeleton.getAttackAnimationImpactFrame("attacking1")).toBe(LPC_SPRITESHEET_DEFAULT_IMPACT_FRAME)
        expect(skeleton.getAttackAnimationImpactFrame("attacking2")).toBe(LPC_SPRITESHEET_DEFAULT_IMPACT_FRAME)
    })

    it("the default impact frame is the creature default the LPC attacks land on", () => {
        const { scene } = createCreatureScene()
        expect(MonsterRegistry.create("armored_skeleton", scene).attackAnimationImpactFrame).toBe(LPC_SPRITESHEET_DEFAULT_IMPACT_FRAME)
    })

    it("derives loop lengths and impact moments from the frame counts", () => {
        for (const animation of LPC_SPRITESHEET_ANIMATIONS) {
            if (animation.key === "idle" || animation.key === "walking") {
                expect(lpcSpritesheetCycleSeconds(animation.key)).toBeCloseTo(animation.usedFramesPerRow / lpcSpritesheetFrameRate(animation.usedFramesPerRow), 9)
            } else {
                expect(lpcSpritesheetImpactFraction(animation.key)).toBeCloseTo((LPC_SPRITESHEET_DEFAULT_IMPACT_FRAME - 1) / animation.usedFramesPerRow, 9)
            }
        }
        expect(LPC_SPRITESHEET_ANIMATIONS.some((animation) => (animation.key as string) === "casting")).toBe(false)
    })
})
