import { creatureRig } from "../../src/game/creature/visual/CreatureRigCatalog"
import { afterEach, describe, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"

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
import type { Character } from "../../src/game/creature/character/Character"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { Dracula } from "../../src/game/creature/classes/Dracula"
import type { CreatureCombat } from "../../src/game/creature/components/CreatureCombat"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { createCombatArena } from "../support/combatArena"
import { createCreatureScene } from "../support/creatureWorld"

void Game

const directions = ["up", "left", "down", "right"] as const
const actions = ["idle", "walking", "attacking1", "attacking2", "casting"] as const
const atlasPaths = creatureRig("dracula")
const atlas = JSON.parse(readFileSync(join(process.cwd(), "public/assets", atlasPaths.atlasPath), "utf8")) as JsonAtlasData

function loadedPaths(visual: { preload(scene: Phaser.Scene): void }): string[] {
    const paths: string[] = []
    const record = (...args: unknown[]) => {
        for (const arg of args.slice(1)) if (typeof arg === "string") paths.push(arg.split("?")[0])
    }
    visual.preload({ load: { atlas: record, json: record, spritesheet: record, svg: record, image: record } } as unknown as Phaser.Scene)
    return paths
}

function combatOf(dracula: Dracula): CreatureCombat {
    return (dracula as unknown as { combat: CreatureCombat }).combat
}

afterEach(() => vi.restoreAllMocks())

describe("Dracula plays his rig atlas (GRI-62)", () => {
    it("builds every action and direction from his own texture, and repeated units add no definition", () => {
        const { scene, anims } = createCreatureScene()
        CharacterRegistry.create("dracula", scene, "dracula-1")
        const created = anims.createCalls

        for (const action of actions) {
            for (const direction of directions) {
                const animation = anims.get(creatureAnimationKey("dracula", action, direction))
                expect(animation, `${action} ${direction}`).toBeDefined()
                expect(new Set(animation.frames.map((frame) => frame.textureKey))).toEqual(new Set(["dracula"]))
            }
        }

        CharacterRegistry.create("dracula", scene, "dracula-2")
        CharacterRegistry.create("dracula", scene, "dracula-3")
        expect(anims.createCalls).toBe(created)
    })

    it("Blood Hunt: retargets the weakest enemy and its reinforced dark strike lands once, on the atlas impact frame", () => {
        const arena = createCombatArena()
        const sturdy = arena.addEnemy(MonsterRegistry.create("zombie", arena.scene), 30, 0)
        const wounded = arena.addEnemy(MonsterRegistry.create("zombie", arena.scene), 40, 0)
        wounded.health = wounded.maxHealth * 0.25
        const dracula = arena.addPlayer(CharacterRegistry.create("dracula", arena.scene, "dracula-hunter") as Dracula, 0, 0)
        dracula.target = sturdy

        dracula.castAbility()
        expect(dracula.target).toBe(wounded)
        expect(dracula.casting).toBe(false)

        const landed = vi.spyOn(combatOf(dracula), "landAttack")
        let frame = 0
        dracula.on("animationupdate", (_animation: unknown, current: { index: number }) => (frame = current.index))
        const hitFrames: number[] = []
        landed.mockImplementation(() => (hitFrames.push(frame), 0))

        const impact = getJsonAtlasImpactFrames(atlas).get(dracula.getAttackingAnimation() as "attacking1")!
        expect(dracula.getAttackAnimationImpactFrame("attacking1")).toBe(impact)

        dracula.startAttack()
        expect(arena.lastPlay(dracula)).toBe(creatureAnimationKey("dracula", "attacking1", dracula.facing))
        arena.playAnimation(dracula)
        expect(hitFrames).toEqual([impact])
        expect(landed.mock.calls[0]).toEqual(["dark", wounded, dracula.attackDamage + dracula.abilityPower])

        // The next attack is a normal one again.
        dracula.startAttack()
        arena.playAnimation(dracula)
        expect(hitFrames).toEqual([impact, impact])
        expect(landed.mock.calls[1][0]).toBe("normal")
        expect(landed.mock.calls[1][2]).toBeUndefined()
    })
})
