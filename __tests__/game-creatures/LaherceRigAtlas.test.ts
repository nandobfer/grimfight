import { characterPortraitPath, CREATURE_RIG_CATALOG } from "../../src/game/creature/visual/CreatureRigCatalog"
import { afterEach, expect, it, vi } from "vitest"

const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    const physics = runtime.Physics as typeof Phaser.Physics
    Object.assign(physics.Arcade.Sprite.prototype, {
        setPipeline(this: { pipeline: string }, name: string) {
            this.pipeline = name
            return this
        },
        resetPipeline(this: { pipeline: string }) {
            this.pipeline = "MultiPipeline"
            return true
        },
    })
    Object.assign(globalThis, { Phaser: runtime })
    return runtime
})
vi.mock("phaser", () => new Proxy({ __esModule: true }, {
    get: (target, key) => key === "default" ? phaser : key in target ? Reflect.get(target, key) : phaser[key],
    has: () => true,
}))

import { Archer } from "../../src/game/creature/classes/Archer"
import { Helyna } from "../../src/game/creature/classes/Helyna"
import { Arrow } from "../../src/game/objects/Projectile/Arrow"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { LAHERCE_VOLLEY_ARROWS, laherceVolleyAngles } from "../../src/game/creature/classes/LaherceVolley"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { createCombatArena } from "../support/combatArena"
import { committedAtlasJson, createCreatureScene } from "../support/creatureWorld"

const original = CreatureVisualRegistry.get("laherce")!
it("shares the flight clip with Helyna and keeps her green tint on human shots only", () => {
    const arena = createCombatArena()
    const healer = arena.addPlayer(new Helyna(arena.scene, "healer"), 12, 8)
    healer.target = arena.addEnemy(MonsterRegistry.create("skeleton", arena.scene), 70, 8)
    const fire = vi.spyOn(Arrow.prototype, "fire")
    const tint = vi.spyOn(Arrow.prototype, "setTint")
    healer.landAttack()
    expect(tint).toHaveBeenCalledWith(0x00ff00)
    expect(fire.mock.contexts[0]).toMatchObject({ sprite: "fx-arrow" })
    healer.druidForm = "bear"
    healer.landAttack()
    expect(fire).toHaveBeenCalledOnce()
})
afterEach(() => {
    vi.restoreAllMocks()
    CreatureVisualRegistry.register("laherce", original)
})

it.each(["atlas"] as const)("Laherce plays both bow attacks and casts Volley with the %s visual", (variant) => {

    const arena = createCombatArena()
    const archer = arena.addPlayer(new Archer(arena.scene, "archer"), 12, 8)
    const target = arena.addEnemy(MonsterRegistry.create("skeleton", arena.scene), 70, 8)
    archer.target = target
    const land = vi.spyOn(archer, "landAttack")
    const atlas = committedAtlasJson("laherce-atlas-data") as JsonAtlasData
    for (const action of ["attacking1", "attacking2"] as const) {
        vi.spyOn(archer, "getAttackingAnimation").mockReturnValue(action)
        land.mockClear()
        archer.startAttack()
        const key = arena.lastPlay(archer)!
        expect(key).toMatch(new RegExp(`^laherce-${action}-`))
        const direction = key.split("-").at(-1)!
        const name = `${action}_${direction}` as keyof JsonAtlasData["animations"]
        const frames = arena.scene.anims.get(key).frames
        expect(frames).toHaveLength(13)
            expect(frames.map((frame) => frame.textureFrame)).toEqual(atlas!.animations[name])
        const impact = atlas!.clips?.[name]?.impactFrame
        expect(impact).toBe(9)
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
    expect(shot.projectile).toMatchObject({ pipeline: "Light2D" })
    expect(others).toHaveLength(0)
    expect(cast).not.toHaveBeenCalled()

    const before = arena.overlaps.length
    shot.callback(shot.projectile, target)
    expect(cast).toHaveBeenCalledTimes(1)
    expect(archer.mana).toBe(0)
    const volley = arena.overlaps.slice(before).filter((overlap) => overlap.projectile.owner === archer && overlap.group === arena.enemyTeam)
    expect(volley).toHaveLength(LAHERCE_VOLLEY_ARROWS)
    const angles = laherceVolleyAngles(Math.atan2(target.y - archer.y, target.x - archer.x))
    volley.forEach(({ projectile }, i) => expect(projectile).toMatchObject({
        x: archer.x, y: archer.y, rotation: angles[i], sprite: "fx-arrow", pipeline: "Light2D",
    }))

    // Nothing else fills the bar again: no second Volley on later frames.
    arena.frame()
    expect(cast).toHaveBeenCalledTimes(1)
})

it.each([undefined, { frames: {} }])("fails explicitly when Laherce's atlas animation data is missing or malformed", (data) => {
    const { scene } = createCreatureScene({ cache: { json: { get: () => data } } })
    expect(() => new Archer(scene, "missing-atlas")).toThrow(/Atlas animation metadata not found for "laherce"/)
})
