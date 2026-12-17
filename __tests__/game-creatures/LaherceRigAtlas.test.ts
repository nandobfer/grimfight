import { afterEach, expect, it, vi } from "vitest"

const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    Object.assign(globalThis, { Phaser: runtime })
    return runtime
})
vi.mock("phaser", () => new Proxy({ __esModule: true }, {
    get: (target, key) => key === "default" ? phaser : key in target ? Reflect.get(target, key) : phaser[key],
    has: () => true,
}))

import { Archer } from "../../src/game/creature/classes/Archer"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { LAHERCE_VOLLEY_ARROWS } from "../../src/game/creature/classes/LaherceVolley"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { LPC_SPRITESHEET_SHOOT_ANIMATION as shoot, LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { migratedCreatureVisual } from "../../src/game/creature/visual/migratedCreatureVisual"
import { createCombatArena } from "../support/combatArena"
import { committedAtlasJson, createCreatureScene } from "../support/creatureWorld"

const original = CreatureVisualRegistry.get("laherce")!
afterEach(() => {
    vi.restoreAllMocks()
    CreatureVisualRegistry.register("laherce", original)
})

it.each(["atlas", "legacy"] as const)("Laherce plays both bow attacks and casts Volley with the %s visual", (variant) => {
    const legacy = variant === "legacy"
    const visual = migratedCreatureVisual("laherce", new Set(legacy ? ["laherce"] : []))
    CreatureVisualRegistry.register("laherce", visual)
    const load = { atlas: vi.fn(), spritesheet: vi.fn(), json: vi.fn() }
    visual.preload({ load } as unknown as Phaser.Scene)
    if (legacy) expect(load.spritesheet.mock.calls[0][1]).toMatch(/^spritesheets\/characters\/laherce\.png(?:\?|$)/)
    else {
        expect(load.atlas.mock.calls[0][1]).toMatch(/^spritesheets\/characters\/laherce-rig\.png(?:\?|$)/)
        expect(load.json.mock.calls[0][1]).toMatch(/^spritesheets\/characters\/laherce-rig\.json(?:\?|$)/)
    }

    const arena = createCombatArena()
    const archer = arena.addPlayer(new Archer(arena.scene, "archer"), 12, 8)
    const target = arena.addEnemy(MonsterRegistry.create("skeleton", arena.scene), 70, 8)
    archer.target = target
    const land = vi.spyOn(archer, "landAttack")
    const atlas = legacy ? undefined : committedAtlasJson("laherce-atlas-data") as JsonAtlasData
    for (const action of ["attacking1", "attacking2"] as const) {
        vi.spyOn(archer, "getAttackingAnimation").mockReturnValue(action)
        land.mockClear()
        archer.startAttack()
        const key = arena.lastPlay(archer)!
        expect(key).toMatch(new RegExp(`^laherce-${action}-`))
        const direction = key.split("-").at(-1)!
        const name = `${action}_${direction}` as keyof JsonAtlasData["animations"]
        const frames = arena.scene.anims.get(key).frames
        expect(frames).toHaveLength(shoot.usedFramesPerRow)
        if (legacy) {
            const column = ["up", "left", "down", "right"].indexOf(direction)
            expect(frames.map((frame) => frame.textureFrame)).toEqual(
                Array.from({ length: shoot.usedFramesPerRow }, (_, index) => shoot.startingFrame + column * LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW + index)
            )
        } else {
            expect(frames.map((frame) => frame.textureFrame)).toEqual(atlas!.animations[name])
        }
        const impact = legacy ? shoot.impactFrame : atlas!.clips?.[name]?.impactFrame
        expect(impact).toBe(shoot.impactFrame)
        for (let index = 1; index <= frames.length; index++) {
            archer.emit("animationupdate", { key }, { index })
            expect(land).toHaveBeenCalledTimes(index < impact! ? 0 : 1)
        }
        archer.emit("animationcomplete", { key })
    }

    // Volley through the normal mana flow: the shot that lands fills the bar and the game casts it.
    const cast = vi.spyOn(archer, "castAbility")
    const shots = () => arena.overlaps.filter((overlap) => overlap.projectile.owner === archer && overlap.group === arena.enemyTeam && !overlap.destroyed)
    for (const pending of shots()) pending.projectile.destroy()
    expect(archer.manaPerAttack).toBeGreaterThan(0)
    archer.mana = archer.maxMana - archer.manaPerAttack
    vi.spyOn(archer, "getAttackingAnimation").mockReturnValue("attacking1")
    archer.startAttack()
    arena.playAnimation(archer)
    const [shot, ...others] = shots()
    expect(others).toHaveLength(0)
    expect(cast).not.toHaveBeenCalled()

    const before = arena.overlaps.length
    shot.callback(shot.projectile, target)
    expect(cast).toHaveBeenCalledTimes(1)
    expect(archer.mana).toBe(0)
    const volley = arena.overlaps.slice(before).filter((overlap) => overlap.projectile.owner === archer && overlap.group === arena.enemyTeam)
    expect(volley).toHaveLength(LAHERCE_VOLLEY_ARROWS)
    volley.forEach(({ projectile }) => expect(projectile).toMatchObject({ x: archer.x, y: archer.y }))

    // Nothing else fills the bar again: no second Volley on later frames.
    arena.frame()
    expect(cast).toHaveBeenCalledTimes(1)
})

it.each([undefined, { frames: {} }])("fails explicitly when Laherce's atlas animation data is missing or malformed", (data) => {
    const { scene } = createCreatureScene({ cache: { json: { get: () => data } } })
    expect(() => new Archer(scene, "missing-atlas")).toThrow(/Atlas animation metadata not found for "laherce"/)
})

it("removing Laherce from the migration list reverts her sprite and portrait alone", async () => {
    vi.resetModules()
    const { RIG_ATLAS_MIGRATIONS, characterPortraitPath } = await import("../../src/game/creature/visual/CreatureVisualMigration")
    const migrations = RIG_ATLAS_MIGRATIONS as Array<(typeof RIG_ATLAS_MIGRATIONS)[number]>
    const index = migrations.findIndex(({ name }) => name === "laherce")
    expect(index).toBeGreaterThanOrEqual(0)
    const [migration] = migrations.splice(index, 1)
    try {
        await import("../../src/game/creature/CharacterRegistry")
        const { CreatureVisualRegistry: registry } = await import("../../src/game/creature/visual/CreatureVisualRegistry")
        expect(registry.get("laherce")?.initialFrame).toBeUndefined()
        expect(characterPortraitPath("laherce", new Set())).toBe("portraits/laherce.webp")
        for (const name of ["dranho", "iago"]) {
            expect(registry.get(name)?.initialFrame).toBe("idle_down_0")
            expect(characterPortraitPath(name, new Set())).toBe(`portraits/${name}-rig.webp`)
        }
    } finally {
        migrations.splice(index, 0, migration)
        vi.resetModules()
    }
})
