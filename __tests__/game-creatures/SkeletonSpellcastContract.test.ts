import "../support/skeletonRuntime"
import { afterEach, expect, it, vi } from "vitest"
import "../../src/game/scenes/Game"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { Skeleton } from "../../src/game/creature/monsters/Skeleton"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { SpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { LPC_SPELLCASTER_ATTACK } from "../../src/game/creature/visual/LpcSpellcasterLayout"
import { LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW, lpcSpritesheetFrameRate } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { createCreatureScene } from "../support/creatureWorld"

afterEach(() => vi.restoreAllMocks())

it.each(["cryomancer", "drainer", "necromancer", "pyromancer"])("skeleton_%s uses the shared LPC attack and no casting row", (kind) => {
    const name = `skeleton_${kind}`
    const { scene, anims } = createCreatureScene()
    const lookup = CreatureVisualRegistry.get.bind(CreatureVisualRegistry)
    vi.spyOn(CreatureVisualRegistry, "get").mockImplementation(key => key === name ? SpritesheetCreatureVisualDefinition.monster(name) : lookup(key))
    const shared = vi.spyOn(Skeleton.prototype as unknown as { extractSkeletonSpellcast(): void }, "extractSkeletonSpellcast")
    const caster = MonsterRegistry.create(name, scene)
    expect(shared).toHaveBeenCalledOnce()
    const actions = kind === "necromancer" ? ["attacking1", "attacking2"] : ["attacking"]
    expect(actions.map(() => caster.getAttackingAnimation())).toEqual(actions)
    const row = LPC_SPELLCASTER_ATTACK
    for (const action of actions) expect(caster.getAttackAnimationImpactFrame(action)).toBe(row.impactFrame)
    const directions = ["up", "left", "down", "right"]
    for (const action of actions) for (const [index, direction] of directions.entries()) {
        const attack = anims.get(`${name}-${action}-${direction}`)
        expect(attack.frameRate).toBe(lpcSpritesheetFrameRate(row.usedFramesPerRow))
        expect(attack.frames.map(frame => frame.textureFrame)).toEqual(Array.from({ length: row.usedFramesPerRow }, (_, i) => row.startingFrame + index * LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW + i))
        expect(anims.exists(`${name}-casting-${direction}`)).toBe(false)
    }
    expect([...anims.animations.keys()].filter(key => key.startsWith(`${name}-`)).sort()).toEqual(["idle", "walking", ...actions].flatMap(action => directions.map(dir => `${name}-${action}-${dir}`)).sort())
})
