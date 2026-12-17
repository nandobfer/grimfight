import { afterEach, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"

const { runtime, fire, storms } = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    Object.assign(globalThis, { Phaser: runtime })
    return { runtime, fire: vi.fn(), storms: [] as { caster: { anims: unknown }; playedBefore: string[] }[] }
})

vi.mock("phaser", () => new Proxy({ __esModule: true }, {
    get: (target, key) => key === "default" ? runtime : key in target ? Reflect.get(target, key) : runtime[key],
    has: () => true,
}))
vi.mock("../../src/game/objects/Projectile/IceShard", () => ({ IceShard: class { fire = fire } }))
// The storm records which animations its caster had started when it appeared.
vi.mock("../../src/game/fx/Blizzard", () => ({
    Blizzard: class {
        constructor(caster: { play: { mock?: { calls: unknown[][] } } }) {
            const calls = caster.play.mock?.calls ?? []
            storms.push({ caster: caster as never, playedBefore: calls.map(([config]) => (typeof config === "string" ? config : (config as { key: string }).key)) })
        }
    },
}))

import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { migratedCreatureVisual } from "../../src/game/creature/visual/migratedCreatureVisual"
import type { RigAtlasMigration } from "../../src/game/creature/visual/CreatureVisualMigration"
import { LPC_SPELLCASTER_ANIMATIONS } from "../../src/game/creature/visual/LpcSpellcasterLayout"
import { LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { createCreatureScene } from "../support/creatureWorld"
import { SorcererTrait } from "../../src/game/systems/Traits/SorcererTrait"

afterEach(() => {
    CreatureVisualRegistry.register("jadis", migratedCreatureVisual("jadis", new Set()))
    vi.restoreAllMocks()
    fire.mockClear()
    storms.length = 0
})

it.each([
    ["atlas", new Set<string>()],
    ["legacy LPC", new Set(["jadis"])],
])("holds the %s casting loop while the Blizzard channel lasts", (_visual, legacy) => {
    CreatureVisualRegistry.register("jadis", migratedCreatureVisual("jadis", legacy))
    const { scene, anims } = createCreatureScene({ state: "fighting" })
    const jadis = CharacterRegistry.create("jadis", scene, "channel-jadis")
    jadis.refreshStats()
    jadis.target = CharacterRegistry.create("arthas", scene, "storm-target")
    const play = vi.fn(() => jadis)
    Object.assign(jadis, { play })
    vi.spyOn(jadis, "updateFacingDirection").mockImplementation(() => { jadis.facing = "left" })
    const casting = creatureAnimationKey("jadis", "casting", "left")
    const idle = creatureAnimationKey("jadis", "idle", "left")
    const played = () => play.mock.calls.map(([config]) => (typeof config === "string" ? config : (config as { key: string }).key))

    jadis.castAbility()
    expect(anims.get(casting)?.frames.length).toBeGreaterThan(0)
    expect(storms).toHaveLength(1)
    expect(storms[0].playedBefore).toEqual([casting])
    expect(play).toHaveBeenLastCalledWith({ key: casting, repeat: -1 }, true)

    // Losing the target mid-storm keeps the channel pose.
    jadis.idle()
    expect(played().at(-1)).toBe(casting)

    // The storm ends and releases her (what `Blizzard` does on destroy).
    jadis.stopChanneling()
    expect(played().at(-1)).toBe(idle)
    expect([jadis.attackLocked, jadis.manaLocked, jadis.moveLocked]).toEqual([false, false, false])
    jadis.stopChanneling()
    expect(played().filter((key) => key === idle)).toHaveLength(1)
})

/** `play` as Phaser 3.90 does it: replacing the current animation stops it (`animationstop`). */
function fakePlayback(jadis: ReturnType<typeof CharacterRegistry.create>) {
    const state: { current?: string; repeat?: number } = {}
    const play = vi.fn((config: string | { key: string; repeat?: number }, ignoreIfPlaying?: boolean) => {
        const key = typeof config === "string" ? config : config.key
        if (ignoreIfPlaying && state.current === key) return jadis
        if (state.current) {
            state.current = undefined
            jadis.emit("animationstop")
        }
        state.current = key
        state.repeat = typeof config === "string" ? undefined : config.repeat
        return jadis
    })
    const complete = () => {
        state.current = undefined
        jadis.emit("animationcomplete")
    }
    const stop = () => {
        if (!state.current) return
        state.current = undefined
        jadis.emit("animationstop")
    }
    Object.assign(jadis, { play, anims: { get: () => null, stop } })
    return { state, play, complete }
}

it.each([
    ["atlas", new Set<string>()],
    ["legacy LPC", new Set(["jadis"])],
])("lets the %s attack in progress land its IceShard when the mana fills before the impact", (_visual, legacy) => {
    CreatureVisualRegistry.register("jadis", migratedCreatureVisual("jadis", legacy))
    const { scene, anims } = createCreatureScene({ state: "fighting" })
    const jadis = CharacterRegistry.create("jadis", scene, "busy-jadis")
    jadis.refreshStats()
    const target = CharacterRegistry.create("arthas", scene, "shard-target")
    jadis.target = target
    const playback = fakePlayback(jadis)
    vi.spyOn(jadis, "updateFacingDirection").mockImplementation(() => { jadis.facing = "down" })
    vi.spyOn(Phaser.Math.RND, "weightedPick").mockReturnValue(1)
    const attack = creatureAnimationKey("jadis", "attacking1", "down")
    const impact = jadis.getAttackAnimationImpactFrame("attacking1")
    const frames = anims.get(attack).frames.length

    jadis.startAttack()
    expect(playback.state.current).toBe(attack)
    for (let index = 1; index < impact; index++) jadis.emit("animationupdate", { key: attack }, { index })

    // Regeneration fills the mana during the anticipation: the storm starts right away...
    jadis.mana = jadis.maxMana - 1
    jadis.regenMana(60_000)
    expect(storms).toHaveLength(1)
    // ...but the attack keeps playing and still lands once, on its impact frame.
    expect(playback.state.current).toBe(attack)
    for (let index = impact; index <= frames; index++) {
        jadis.emit("animationupdate", { key: attack }, { index })
        expect(fire).toHaveBeenCalledTimes(1)
    }
    expect(fire).toHaveBeenCalledExactlyOnceWith(target)

    playback.complete()
    expect(jadis.attacking).toBe(false)
    expect(playback.state).toEqual({ current: creatureAnimationKey("jadis", "casting", "down"), repeat: -1 })
    expect(fire).toHaveBeenCalledTimes(1)
})

it.each([
    ["atlas", new Set<string>()],
    ["legacy LPC", new Set(["jadis"])],
])("dies frozen in idle, not casting, when killed between the Blizzard cast and the end of her %s attack", (_visual, legacy) => {
    CreatureVisualRegistry.register("jadis", migratedCreatureVisual("jadis", legacy))
    const { scene } = createCreatureScene({ state: "fighting" })
    const jadis = CharacterRegistry.create("jadis", scene, "doomed-jadis")
    jadis.refreshStats()
    jadis.target = CharacterRegistry.create("arthas", scene, "killer")
    const playback = fakePlayback(jadis)
    vi.spyOn(jadis, "updateFacingDirection").mockImplementation(() => { jadis.facing = "down" })
    vi.spyOn(Phaser.Math.RND, "weightedPick").mockReturnValue(1)
    const attack = creatureAnimationKey("jadis", "attacking1", "down")

    jadis.startAttack()
    jadis.emit("animationupdate", { key: attack }, { index: 1 })
    jadis.mana = jadis.maxMana - 1
    jadis.regenMana(60_000)
    expect(storms).toHaveLength(1)
    const playsBeforeDeath = playback.play.mock.calls.length
    // A team still standing: the death does not end the round.
    Object.assign(jadis, { team: { emit: vi.fn(), isWiped: () => false } })

    jadis.die()
    const keysAfterDeath = playback.play.mock.calls.slice(playsBeforeDeath).map(([config]) => (typeof config === "string" ? config : config.key))
    expect(keysAfterDeath.some((key) => key.includes("-casting-"))).toBe(false)
    expect(playback.state.current).toBeUndefined()
    expect(jadis.active).toBe(false)

    // The storm keeps its own lifetime and still releases her when it ends, without reviving a pose.
    jadis.stopChanneling()
    expect(playback.play.mock.calls.length).toBe(playsBeforeDeath + keysAfterDeath.length)
    expect(fire).not.toHaveBeenCalled()
})

it.each([
    ["atlas", new Set<string>()],
    ["legacy LPC", new Set(["jadis"])],
])("cancels the %s attack waiting for its impact when its target falls during a storm, without hitting the next one", (_visual, legacy) => {
    CreatureVisualRegistry.register("jadis", migratedCreatureVisual("jadis", legacy))
    const { scene } = createCreatureScene({ state: "fighting" })
    const jadis = CharacterRegistry.create("jadis", scene, "retarget-jadis")
    jadis.refreshStats()
    const first = CharacterRegistry.create("arthas", scene, "first-target")
    const far = CharacterRegistry.create("arthas", scene, "far-target")
    jadis.target = first
    const playback = fakePlayback(jadis)
    vi.spyOn(jadis, "updateFacingDirection").mockImplementation(() => { jadis.facing = "down" })
    vi.spyOn(jadis, "getClosestEnemy").mockReturnValue(far)
    vi.spyOn(jadis, "stopMoving").mockImplementation(() => undefined)
    vi.spyOn(Phaser.Math.RND, "weightedPick").mockReturnValue(1)
    const attack = creatureAnimationKey("jadis", "attacking1", "down")
    const impact = jadis.getAttackAnimationImpactFrame("attacking1")

    jadis.startAttack()
    jadis.emit("animationupdate", { key: attack }, { index: 1 })
    jadis.mana = jadis.maxMana - 1
    jadis.regenMana(60_000)
    expect(storms).toHaveLength(1)
    expect(playback.state.current).toBe(attack)

    // The first target falls before the impact: she picks the next (out of range) enemy.
    jadis.newTarget()
    expect(jadis.target).toBe(far)
    expect(jadis.attacking).toBe(false)
    expect(playback.state).toEqual({ current: creatureAnimationKey("jadis", "casting", "down"), repeat: -1 })
    // The old attack's impact frame no longer fires anything.
    jadis.emit("animationupdate", { key: attack }, { index: impact })
    expect(fire).not.toHaveBeenCalled()
})

it("does not animate or turn her fallen body when the Sorcerer trait recasts after her death", () => {
    const pending: (() => void)[] = []
    const { scene } = createCreatureScene({ state: "fighting", scheduleRoundCall: (_delay: number, callback: () => void) => void pending.push(callback) })
    const jadis = CharacterRegistry.create("jadis", scene, "trait-jadis")
    jadis.refreshStats()
    jadis.target = CharacterRegistry.create("arthas", scene, "trait-target")
    const trait = new SorcererTrait(["jadis"])
    trait.activeStage = Math.min(...trait.stages.keys())
    trait.tryApply(jadis)
    const playback = fakePlayback(jadis)
    vi.spyOn(jadis, "updateFacingDirection").mockImplementation(() => { jadis.facing = "up" })
    Object.assign(jadis, { team: { emit: vi.fn(), isWiped: () => false } })

    // Her own cast: the trait schedules the extra cast.
    jadis.castAbility()
    jadis.emit("cast")
    expect(pending).toHaveLength(1)
    expect(playback.state.current).toBe(creatureAnimationKey("jadis", "casting", "up"))

    jadis.die()
    const playsAfterDeath = playback.play.mock.calls.length
    const facing = jadis.facing

    // The trait's real callback fires on a fallen Jadis: the storm still comes, the body stays still.
    pending.shift()!()
    expect(storms).toHaveLength(2)
    expect(playback.play.mock.calls.length).toBe(playsAfterDeath)
    expect(jadis.facing).toBe(facing)
    expect(playback.state.current).toBeUndefined()

    // Both storms end: nothing plays on the body either.
    jadis.stopChanneling()
    jadis.stopChanneling()
    expect(playback.play.mock.calls.length).toBe(playsAfterDeath)
})

it("keeps the channel pose until the last of two overlapping storms ends (Sorcerer trait recast)", () => {
    const { scene } = createCreatureScene({ state: "fighting" })
    const jadis = CharacterRegistry.create("jadis", scene, "twin-storm-jadis")
    jadis.refreshStats()
    jadis.target = CharacterRegistry.create("arthas", scene, "twin-target")
    const playback = fakePlayback(jadis)
    vi.spyOn(jadis, "updateFacingDirection").mockImplementation(() => { jadis.facing = "right" })
    const casting = creatureAnimationKey("jadis", "casting", "right")
    const locks = () => [jadis.attackLocked, jadis.manaLocked, jadis.moveLocked]

    // Her own cast, then the trait's second cast while the first storm still rages.
    jadis.castAbility()
    jadis.castAbility(0.5)
    expect(storms).toHaveLength(2)
    expect(playback.state.current).toBe(casting)

    // The first storm ends: the second keeps her channeling.
    jadis.stopChanneling()
    expect(playback.state.current).toBe(casting)
    expect(locks()).toEqual([true, true, true])

    // The last storm ends: back to idle, unlocked.
    jadis.stopChanneling()
    expect(playback.state.current).toBe(creatureAnimationKey("jadis", "idle", "right"))
    expect(locks()).toEqual([false, false, false])
})

it("falls back to the LPC sheet and the legacy portrait once her migration entry is removed", async () => {
    vi.resetModules()
    const migration = await import("../../src/game/creature/visual/CreatureVisualMigration")
    const entries = migration.RIG_ATLAS_MIGRATIONS as RigAtlasMigration[]
    const index = entries.findIndex((entry) => entry.name === "jadis")
    expect(index).toBeGreaterThanOrEqual(0)
    entries.splice(index, 1)

    const { CharacterRegistry: Registry } = await import("../../src/game/creature/CharacterRegistry")
    const { CreatureVisualRegistry: Visuals } = await import("../../src/game/creature/visual/CreatureVisualRegistry")
    const { JsonAtlasCreatureVisualDefinition } = await import("../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition")
    const { SpritesheetCreatureVisualDefinition } = await import("../../src/game/creature/visual/SpritesheetCreatureVisualDefinition")
    const { createCreatureScene: freshScene } = await import("../support/creatureWorld")

    const visual = Visuals.get("jadis")
    expect(visual).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
    expect(visual).not.toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
    const { scene, anims } = freshScene()
    const jadis = Registry.create("jadis", scene, "unmigrated-jadis")
    expect(jadis.name).toBe("jadis")
    const shoot = LPC_SPELLCASTER_ANIMATIONS.casting
    expect(anims.get(creatureAnimationKey("jadis", "casting", "up")).frames.map((frame) => frame.textureFrame)[0]).toBe(shoot.startingFrame)
    expect(migration.characterPortraitPath("jadis", new Set())).toBe(migration.legacyPortraitPath("jadis"))
    expect(migration.characterPortraitPath("jadis", new Set(["jadis"]))).toBe(migration.legacyPortraitPath("jadis"))
    vi.resetModules()
})

it.each([1, 2])("fires a single IceShard at the atlas impact of attack %i", (variant) => {
    const { scene, anims } = createCreatureScene({ state: "fighting" })
    const jadis = CharacterRegistry.create("jadis", scene, "jadis-test")
    jadis.refreshStats()
    const target = CharacterRegistry.create("arthas", scene, "target")
    jadis.target = target
    const play = vi.fn(() => jadis)
    Object.assign(jadis, { anims: { get: () => null }, play })
    vi.spyOn(jadis, "updateFacingDirection").mockImplementation(() => { jadis.facing = "down" })
    // The variant is a per-unit alternation (no gameplay draw, GRI-70): pick it directly.
    vi.spyOn(jadis, "getAttackingAnimation").mockReturnValue(`attacking${variant}`)

    const action = `attacking${variant}`
    const key = creatureAnimationKey("jadis", action, "down")
    const atlas = JSON.parse(readFileSync(join(process.cwd(), "public/assets/spritesheets/characters/jadis-rig.json"), "utf8"))
    const impact = atlas.clips[`${action}_down`].impactFrame
    jadis.startAttack()
    expect(play).toHaveBeenCalledWith(expect.objectContaining({ key, frameRate: anims.get(key).frames.length * jadis.getAttackingSpeed() }), true)
    for (let index = 1; index <= anims.get(key).frames.length; index++) {
        jadis.emit("animationupdate", { key }, { index })
        expect(fire).toHaveBeenCalledTimes(index < impact ? 0 : 1)
    }
    jadis.emit("animationcomplete")
    expect(fire).toHaveBeenCalledExactlyOnceWith(target)
    expect(jadis.attacking).toBe(false)
    const createCalls = anims.createCalls
    CharacterRegistry.create("jadis", scene, "jadis-copy")
    expect(anims.createCalls).toBe(createCalls)
    expect([...anims.animations.keys()].filter((name) => name.startsWith("jadis-"))).toHaveLength(20)
})

it("uses Jadis's spellcast and shoot rows on the LPC sheet after reversal", () => {
    CreatureVisualRegistry.register("jadis", migratedCreatureVisual("jadis", new Set(["jadis"])))
    const { scene, anims } = createCreatureScene()
    const jadis = CharacterRegistry.create("jadis", scene, "legacy-jadis")
    const { attacking, casting } = LPC_SPELLCASTER_ANIMATIONS
    const rows = [{ key: "attacking1", ...attacking }, { key: "attacking2", ...attacking }, { key: "casting", ...casting }] as const
    for (const row of rows) {
        for (const [column, direction] of (["up", "left", "down", "right"] as const).entries()) {
            const start = row.startingFrame + column * LPC_SPRITESHEET_TOTAL_FRAMES_PER_ROW
            const animation = anims.get(creatureAnimationKey("jadis", row.key, direction))
            expect(animation.frames.map((frame) => frame.textureFrame)).toEqual(Array.from({ length: row.usedFramesPerRow }, (_, index) => start + index))
        }
        if ("impactFrame" in row) expect(jadis.getAttackAnimationImpactFrame(row.key)).toBe(row.impactFrame)
    }
})
