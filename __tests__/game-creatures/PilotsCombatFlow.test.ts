import { afterEach, describe, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"

// Rig atlas pilots (GRI-36) built for real on the Phaser runtime stub, next to creatures that keep
// their legacy visuals, sharing one game-wide animation manager as in the running game.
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
import { Knight } from "../../src/game/creature/classes/Maximus"
import { MagicShieldFx } from "../../src/game/fx/MagicShieldFx"
import type { Creature } from "../../src/game/creature/Creature"
import type { Character } from "../../src/game/creature/character/Character"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import type { Monster } from "../../src/game/creature/monsters/Monster"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { RIG_ATLAS_MIGRATIONS, rigAtlasPaths, rigAtlasTextures, type RigAtlasMigration } from "../../src/game/creature/visual/CreatureVisualMigration"
import { Dot } from "../../src/game/objects/StatusEffect/Dot"
import { isLegacyAttackAction, LEGACY_ATTACK_ACTIONS, LEGACY_ATTACK_SHEETS, legacyAttackRow, type LegacyAttackPreview } from "../../src/game/creature/visual/LegacyAttackSheets"
import { legacyAnimationFrames } from "../../src/preview/previewCompare"
import type { Helyna } from "../../src/game/creature/classes/Helyna"
import { ShapeshiftCreatureVisualDefinition } from "../../src/game/creature/visual/ShapeshiftCreatureVisualDefinition"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { LPC_SPRITESHEET_ANIMATIONS, LPC_SPRITESHEET_SHOOT_ANIMATION } from "../../src/game/creature/visual/LpcSpritesheetLayout"
import { Fireball } from "../../src/game/objects/Projectile/Fireball"
import { migratedCreatureVisual, RIG_ATLAS_INITIAL_FRAME } from "../../src/game/creature/visual/migratedCreatureVisual"
import { SpritesheetCreatureVisualDefinition, SvgSpritesheetCreatureVisualDefinition } from "../../src/game/creature/visual/SpritesheetCreatureVisualDefinition"
import { createCreatureScene } from "../support/creatureWorld"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"
import { textureVisuals } from "../support/textureVisuals"

void Game

const directions = ["up", "left", "down", "right"] as const
const actions = ["idle", "walking", "attacking1", "attacking2", "casting"] as const
// Helyna (GRI-56) shapeshifts: her registered visual carries three atlases and has its own tests below.
const pilots = RIG_ATLAS_MIGRATIONS.filter((migration) => !migration.forms).map((migration) => migration.name)
/** Legacy attack sheets of the characters currently migrated (removing an entry reverts one for good). */
const migratedAttackSheets = LEGACY_ATTACK_SHEETS.filter((sheet) => pilots.includes(sheet.creature))

function atlasOf(name: string): JsonAtlasData {
    const texture = RIG_ATLAS_MIGRATIONS.flatMap(rigAtlasTextures).find((entry) => entry.name === name)!
    return JSON.parse(readFileSync(join(process.cwd(), "public/assets", rigAtlasPaths(texture).atlasPath), "utf8")) as JsonAtlasData
}

function build(name: string, scene: Game): Creature {
    const migration = RIG_ATLAS_MIGRATIONS.find((entry) => entry.name === name)
    if (migration?.kind === "monster" || MonsterRegistry.names().includes(name)) return MonsterRegistry.create(name, scene)
    return CharacterRegistry.create(name, scene, `${name}-${Math.random()}`)
}

/** Lets a test see what each sprite asks `play` for (the stub sprite has no local animations). */
function observePlays(creature: Creature) {
    const plays: Phaser.Types.Animations.PlayAnimationConfig[] = []
    Object.assign(creature, {
        anims: { get: () => null },
        play: (config: Phaser.Types.Animations.PlayAnimationConfig) => {
            plays.push(config)
            return creature
        },
    })
    return plays
}

function definitions(manager: FakeAnimationManager) {
    return [...manager.animations.values()].map((animation) => JSON.stringify(animation))
}

afterEach(() => vi.restoreAllMocks())

describe("rig atlas pilots in the game (GRI-36)", () => {
    it.each(pilots)("%s is registered with its rig atlas, a full-size initial frame and its own texture key", (name) => {
        const visual = CreatureVisualRegistry.get(name)
        expect(visual).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(visual?.textureKey).toBe(name)
        expect(visual?.initialFrame).toBe(RIG_ATLAS_INITIAL_FRAME)
        expect(atlasOf(name).frames[RIG_ATLAS_INITIAL_FRAME].sourceSize).toEqual({ w: 64, h: 64 })
    })

    it("pilots and legacy creatures fight in one game: every animation exists, keys never collide, repeats add nothing", () => {
        const { scene, anims } = createCreatureScene()
        // Migrated creatures next to legacy ones, including an LPC skeleton variant (same family as the atlas skeleton).
        // The creatures repeated below are in the first pass whether or not they are still migrated.
        const roster = [...new Set([...pilots, "zombie", "demonic", "iago", "skeleton", "helyna", "arthas", "fandral", "armored_skeleton", "slime", "skeleton_necromancer"])]

        for (const name of roster) build(name, scene)
        const afterFirst = anims.createCalls
        const shared = definitions(anims)
        for (const name of roster) build(name, scene)
        for (let copy = 0; copy < 3; copy++) {
            build("zombie", scene)
            build("demonic", scene)
            build("iago", scene)
            build("mordred", scene)
            build("skeleton", scene)
            build("armored_skeleton", scene)
            build("maximus", scene)
            build("vania", scene)
            build("ymir", scene)
        }

        expect(anims.createCalls).toBe(afterFirst)
        expect(definitions(anims)).toEqual(shared)
        for (const name of pilots) {
            for (const action of actions) {
                for (const direction of directions) {
                    const animation = anims.get(creatureAnimationKey(name, action, direction))
                    expect(animation, `${name} ${action} ${direction}`).toBeDefined()
                    // Every frame comes from the pilot's own atlas texture.
                    expect(new Set(animation.frames.map((frame) => frame.textureKey))).toEqual(new Set([name]))
                }
            }
        }
        const variantWalk = anims.get(creatureAnimationKey("armored_skeleton", "walking", "down"))
        expect(new Set(variantWalk.frames.map((frame) => frame.textureKey))).toEqual(new Set(["armored_skeleton"]))
        expect(anims.exists(creatureAnimationKey("slime", "casting", "down"))).toBe(true)
    })

    it.each(pilots)("%s lands each attack exactly once, on the impact frame its atlas declares", (name) => {
        const { scene } = createCreatureScene()
        const creature = build(name, scene)
        const impacts = getJsonAtlasImpactFrames(atlasOf(name))

        for (const action of ["attacking1", "attacking2"] as const) {
            const impactFrame = impacts.get(action)!
            expect(creature.getAttackAnimationImpactFrame(action)).toBe(impactFrame)

            const plays = observePlays(creature)
            const key = creatureAnimationKey(name, action, "down")
            const frameCount = scene.anims.get(key).frames.length
            const hits: number[] = []
            creature.onAnimationFrame(key, creature.getAttackAnimationImpactFrame(action), () => hits.push(1))
            for (let index = 1; index <= frameCount; index++) creature.emit("animationupdate", { key }, { index })
            creature.emit("animationcomplete")

            expect(hits).toEqual([1])
            expect(plays[0].frameRate).toBe(frameCount * creature.getAttackingSpeed())
        }
    })

    it.each(RIG_ATLAS_MIGRATIONS.filter((migration) => migration.kind === "monster").map((migration) => migration.name))(
        "a boss %s grows without creating its own animations or texture",
        (name) => {
            const { scene, anims } = createCreatureScene()
            const regular = MonsterRegistry.create(name, scene) as Monster
            const created = anims.createCalls
            const boss = MonsterRegistry.create(name, scene) as Monster
            boss.makeBoss(regular.challengeRating * 4)

            expect(boss.baseScale).toBeGreaterThan(regular.baseScale)
            expect(anims.createCalls).toBe(created)
            expect(CreatureVisualRegistry.get(name)?.textureKey).toBe(name)
        }
    )

    it.each(["attacking1", "attacking2"] as const)("Lizwan applies poison only at the %s impact", (action) => {
        const { scene } = createCreatureScene()
        const lizwan = build("lizwan", scene)
        const target = build("zombie", scene)
        const plays = observePlays(lizwan)
        lizwan.target = target
        vi.spyOn(lizwan, "getAttackingAnimation").mockReturnValue(action)
        vi.spyOn(target, "takeDamage").mockImplementation(() => 0)

        lizwan.startAttack()
        const { key } = plays[0]
        const impact = getJsonAtlasImpactFrames(atlasOf("lizwan")).get(action)!
        const poisons = () => [...target.statusEffects].filter((effect) => effect instanceof Dot && effect.damageType === "poison")
        lizwan.emit("animationupdate", { key }, { index: impact - 1 })
        expect(poisons()).toHaveLength(0)
        lizwan.emit("animationupdate", { key }, { index: impact })
        expect(poisons()).toHaveLength(1)
        lizwan.emit("animationupdate", { key }, { index: impact + 1 })
        lizwan.emit("animationcomplete")
        expect(poisons()).toHaveLength(1)
    })

    /** A fighting Maximus whose Raise Shield FX are collected and whose mana is read as each cast starts. */
    function fightingMaximus(id: string) {
        const add = vi.fn<(object: unknown) => void>()
        const { scene } = createCreatureScene({ state: "fighting" })
        const maximus = CharacterRegistry.create("maximus", scene, id) as Knight
        maximus.calculateStats()
        maximus.refreshStats()
        Object.assign(scene, { add: { existing: add } })
        const effects = () => add.mock.calls.map(([object]) => object).filter((object): object is MagicShieldFx => object instanceof MagicShieldFx)
        // Mana when the cast starts, before `startCastingAbility` empties the bar.
        const manaAtCastStart: number[] = []
        const startCasting = maximus.startCastingAbility.bind(maximus)
        maximus.startCastingAbility = () => {
            manaAtCastStart.push(maximus.mana)
            startCasting()
        }
        return { maximus, effects, manaAtCastStart }
    }

    it("Maximus casts Raise Shield when his mana fills in a fight: shield and FX at his position, at that moment", () => {
        const { maximus, effects, manaAtCastStart } = fightingMaximus("shield")
        const cast = vi.spyOn(maximus, "castAbility")
        const casts: { at: [number, number]; shieldBefore: number; effects: number }[] = []
        let shieldBefore = maximus.shield
        maximus.on("cast", () => casts.push({ at: [maximus.x, maximus.y], shieldBefore, effects: effects().length }))

        // Regeneration and landed hits, as in combat, while he walks; no direct call to the ability.
        for (let step = 1; step <= 2000 && casts.length === 0; step++) {
            maximus.setPosition(100 + step, 180 + step / 2)
            shieldBefore = maximus.shield
            expect(effects()).toHaveLength(0)
            maximus.selfUpdate(50)
            if (step % 10 === 0) maximus.onHit(undefined)
        }

        expect(cast).toHaveBeenCalledOnce()
        expect(casts).toHaveLength(1)
        expect(manaAtCastStart).toEqual([maximus.maxMana])
        const [{ at, effects: created }] = casts
        expect(created).toBe(1)
        expect(effects()[0]).toMatchObject({ x: at[0], y: at[1], sprite: "magic_shield" })
        expect(maximus.shield).toBeGreaterThan(casts[0].shieldBefore)
        expect(maximus.mana).toBe(0)
        expect(maximus.casting).toBe(false)
        effects()[0].cleanup()
    })

    it("Maximus does not raise his shield one gain short of a full bar, and does on the gain that fills it", () => {
        const { maximus, effects, manaAtCastStart } = fightingMaximus("threshold")
        const short = maximus.maxMana * 0.99

        maximus.gainMana(short)

        expect(maximus.mana).toBe(short)
        expect(manaAtCastStart).toEqual([])
        expect(maximus.shield).toBe(0)
        expect(effects()).toHaveLength(0)

        maximus.gainMana(maximus.maxMana - short)

        expect(manaAtCastStart).toEqual([maximus.maxMana])
        expect(maximus.shield).toBeGreaterThan(0)
        expect(effects()).toHaveLength(1)
        effects()[0].cleanup()
    })
})

describe("Helyna's form visuals in combat", () => {
    const registered = CreatureVisualRegistry.get("helyna")!
    afterEach(() => CreatureVisualRegistry.register("helyna", registered))

    it.each([false, true])("switches as one visual family (legacy: %s)", (legacy) => {
        expect(registered).toBeInstanceOf(ShapeshiftCreatureVisualDefinition)
        CreatureVisualRegistry.register("helyna", migratedCreatureVisual("helyna", new Set(legacy ? ["helyna"] : [])))
        const { scene, anims } = createCreatureScene()
        const helyna = build("helyna", scene) as Helyna
        helyna.refreshStats()
        const scale = helyna.scale
        const texture = vi.fn(() => helyna)
        Object.assign(helyna, { setTexture: texture })
        const plays = observePlays(helyna)
        const shift = Reflect.get(helyna, "shapeshift").bind(helyna) as (form: string, multiplier: number) => void
        const revert = Reflect.get(helyna, "returnToHuman").bind(helyna) as () => void
        const switchFrame = legacy ? undefined : RIG_ATLAS_INITIAL_FRAME
        const created = anims.createCalls
        build("helyna", scene)
        expect(anims.createCalls).toBe(created)

        for (const name of ["helyna", "druid_bear", "druid_cat"]) {
            for (const action of actions) for (const direction of directions) {
                expect(anims.exists(creatureAnimationKey(name, action, direction))).toBe(!legacy || action !== "casting")
            }
        }
        const action = "attacking1"
        const humanImpact = helyna.getAttackAnimationImpactFrame(action)
        for (const form of ["bear", "cat"]) {
            const key = `druid_${form}`
            shift(form, 1)
            expect(texture).toHaveBeenLastCalledWith(key, switchFrame)
            expect(helyna.scale).toBeCloseTo(scale * (form === "bear" ? 1.5 : 1))
            expect(helyna.getAnimationTextureName()).toBe(key)
            const declared = legacy ? humanImpact : getJsonAtlasImpactFrames(atlasOf(key)).get(action)
            expect(helyna.getAttackAnimationImpactFrame(action)).toBe(declared)

            // A distinct frame proves the scope, independently of the current assets sharing a timeline.
            const scopedImpact = humanImpact - 1
            helyna.setAttackAnimationImpactFrame(action, scopedImpact, key)
            expect(helyna.getAttackAnimationImpactFrame(action)).toBe(scopedImpact)
            const animation = creatureAnimationKey(key, action, helyna.facing)
            const hit = vi.fn()
            helyna.onAnimationFrame(animation, helyna.getAttackAnimationImpactFrame(action), hit)
            expect(plays.at(-1)?.key).toBe(animation)
            for (let index = 1; index <= anims.get(animation).frames.length; index++) helyna.emit("animationupdate", { key: animation }, { index })
            helyna.emit("animationcomplete")
            expect(hit).toHaveBeenCalledOnce()

            revert()
            expect(texture).toHaveBeenLastCalledWith("helyna", switchFrame)
            expect(helyna.scale).toBeCloseTo(scale)
            expect(helyna.getAttackAnimationImpactFrame(action)).toBe(humanImpact)
        }
        expect(helyna.getAttackAnimationImpactFrame("unconfigured")).toBe(helyna.attackAnimationImpactFrame)
    })

    it.each([undefined, { frames: {} }])("fails explicitly when the jaguar atlas lacks animation metadata (%j)", (replacement) => {
        const { scene } = createCreatureScene()
        const read = scene.cache.json.get.bind(scene.cache.json)
        vi.spyOn(scene.cache.json, "get").mockImplementation((key) => key === "druid_cat-atlas-data" ? replacement : read(key))
        expect(() => build("helyna", scene)).toThrow('Atlas animation metadata not found for "druid_cat"')
    })

    it("registers a different atlas impact for a form without overwriting Helyna's", () => {
        const { scene } = createCreatureScene()
        const read = scene.cache.json.get.bind(scene.cache.json)
        const bear = atlasOf("druid_bear")
        const action = "attacking1"
        const humanImpact = getJsonAtlasImpactFrames(atlasOf("helyna")).get(action)!
        const bearImpact = humanImpact - 1
        for (const direction of directions) bear.clips![`${action}_${direction}`]!.impactFrame = bearImpact
        vi.spyOn(scene.cache.json, "get").mockImplementation((key) => key === "druid_bear-atlas-data" ? bear : read(key))

        const helyna = build("helyna", scene) as Helyna
        expect(helyna.getAttackAnimationImpactFrame(action)).toBe(humanImpact)
        helyna.druidForm = "bear"
        expect(helyna.getAttackAnimationImpactFrame(action)).toBe(bearImpact)
    })
})

describe("returning a pilot to its legacy visual (GRI-36)", () => {
    const registered = new Map([...new Set([...pilots, "demonic"])].map((name) => [name, CreatureVisualRegistry.get(name)!]))
    afterEach(() => {
        for (const [name, visual] of registered) CreatureVisualRegistry.register(name, visual)
    })

    it.each(migratedAttackSheets.map((sheet) => [sheet.creature, sheet] as const))("%s loads its attack sheet only in legacy mode and plays the correct attack action", (name, sheet) => {
        const load = { atlas: vi.fn(), json: vi.fn(), spritesheet: vi.fn() }
        const loaderScene = { load } as unknown as Phaser.Scene
        migratedCreatureVisual(name, new Set()).preload(loaderScene)
        expect(load.spritesheet).not.toHaveBeenCalled()
        const rigged = createCreatureScene()
        const rig = build(name, rigged.scene)
        // Both rig variants play, chosen without the gameplay generator (loot and every other roll
        // stay the same whichever visual is active).
        const weightedPick = vi.spyOn(Phaser.Math.RND, "weightedPick")
        const variants = Array.from({ length: 4 }, () => rig.getAttackingAnimation())
        expect(new Set(variants)).toEqual(new Set(["attacking1", "attacking2"]))
        expect(weightedPick).not.toHaveBeenCalled()
        if (sheet.rows) {
            for (const action of LEGACY_ATTACK_ACTIONS) expect(rigged.anims.get(creatureAnimationKey(name, action, "down")).frames[0].textureKey).toBe(name)
        } else {
            expect(rigged.anims.exists(creatureAnimationKey(name, sheet.action, "down"))).toBe(false)
        }
        // The atlas path keeps the creature origin and body: no listener swaps them during attacks.
        expect(rig.listenerCount("animationstart")).toBe(0)

        const legacy = migratedCreatureVisual(name, new Set([name]))
        legacy.preload(loaderScene)
        expect(load.spritesheet).toHaveBeenCalledWith(sheet.textureKey, expect.stringContaining(sheet.path), { frameWidth: sheet.frameSize })
        CreatureVisualRegistry.register(name, legacy)
        const { scene, anims } = createCreatureScene()
        const old = build(name, scene)
        // A single-row sheet plays as its own action; a sheet with a row per attack (Freud) plays
        // `attacking1` and `attacking2`, alternated without the gameplay generator.
        const legacyActions: string[] = sheet.rows ? [...LEGACY_ATTACK_ACTIONS] : [sheet.action]
        const legacyPlayed = Array.from({ length: 4 }, () => old.getAttackingAnimation())
        expect(new Set(legacyPlayed)).toEqual(new Set(legacyActions))
        expect(weightedPick).not.toHaveBeenCalled()
        // The preview reads the sheet from the atlas `meta.legacy.attack`: it must show the frames the game plays.
        const previewAttack = (atlasOf(name).meta as { legacy: { attack: LegacyAttackPreview } }).legacy.attack
        for (const action of legacyActions) {
            const row = legacyAttackRow(sheet, isLegacyAttackAction(action) ? action : undefined)
            expect(old.getAttackAnimationImpactFrame(action)).toBe(row.impactFrame)
            expect(anims.get(creatureAnimationKey(name, action, "down")).frames).toHaveLength(row.usedFramesPerRow)
            for (const [column, direction] of directions.entries()) {
                const played = anims.get(creatureAnimationKey(name, action, direction)).frames
                const shown = legacyAnimationFrames("lpc", isLegacyAttackAction(action) ? action : "attacking1", column, previewAttack)!
                expect(new Set(played.map((frame) => frame.textureKey))).toEqual(new Set([sheet.textureKey]))
                expect(played.map((frame) => frame.textureFrame)).toEqual(Array.from({ length: shown.end - shown.start + 1 }, (_, index) => shown.start + index))
                expect(shown.frameCount).toBe(row.usedFramesPerRow)
                expect(shown.impactFrame).toBe(old.getAttackAnimationImpactFrame(action))
            }
        }
        if (!sheet.rows) expect(anims.exists(creatureAnimationKey(name, "attacking1", "down"))).toBe(false)
        const setOrigin = vi.fn()
        const setOffset = vi.fn()
        Object.assign(old, { setOrigin, body: { setOffset } })
        for (const action of legacyActions) {
            old.emit("animationstart", { key: creatureAnimationKey(name, "idle", "down") })
            old.emit("animationstart", { key: creatureAnimationKey(name, action, "down") })
            expect(setOrigin).toHaveBeenLastCalledWith(sheet.origin.x, sheet.origin.y)
            expect(setOffset).toHaveBeenLastCalledWith(sheet.bodyOffset.x, sheet.bodyOffset.y)
        }
        old.emit("animationstart", { key: creatureAnimationKey(name, "idle", "down") })
        expect(setOrigin).toHaveBeenLastCalledWith(0.5, 0.75)
        expect(setOffset).toHaveBeenLastCalledWith(0, 0)
        // Destroying the sprite drops the origin swap with it.
        old.emit("destroy")
        expect(old.listenerCount("animationstart")).toBe(0)
    })

    it("every migrated character with a legacy attack sheet is an LPC character whose atlas declares that sheet", () => {
        for (const sheet of migratedAttackSheets) {
            expect(RIG_ATLAS_MIGRATIONS.find((migration) => migration.name === sheet.creature)).toEqual({ name: sheet.creature, kind: "character", legacy: "lpc" })
            expect((atlasOf(sheet.creature).meta as { legacy: { attack: LegacyAttackPreview } }).legacy.attack).toMatchObject({
                path: sheet.path,
                frameSize: sheet.frameSize,
                impactFrame: sheet.impactFrame,
                ...(sheet.rows ? { rows: sheet.rows } : {}),
            })
        }
    })

    it.each(["atlas", "legacy"])("Demonic's %s attacks launch one Fireball on the shooting impact", (visual) => {
        const name = "demonic"
        // The exported atlas and the LPC sheet, set explicitly: neither depends on the migration list.
        CreatureVisualRegistry.register(
            name,
            visual === "legacy" ? SpritesheetCreatureVisualDefinition.monster(name) : JsonAtlasCreatureVisualDefinition.monster(name, RIG_ATLAS_INITIAL_FRAME)
        )
        const { scene, anims } = createCreatureScene({ state: "fighting", playerTeam: { contains: () => false, minions: {} } })
        const creature = MonsterRegistry.create(name, scene)
        const target = MonsterRegistry.create("zombie", scene)
        const scheduled: (() => void)[] = []
        Object.assign(scene.playerTeam, { getChildren: () => [target] })
        vi.spyOn(scene, "scheduleRoundCall").mockImplementation((_delay, launch) => {
            scheduled.push(launch)
            return { remove: () => undefined } as unknown as Phaser.Time.TimerEvent
        })
        creature.target = target
        creature.setPosition(120, 180)
        vi.spyOn(creature, "updateFacingDirection").mockImplementation(() => undefined)
        const warning = vi.spyOn(console, "warn")
        const launches: Fireball[] = []
        const fire = vi.spyOn(Fireball.prototype, "fire").mockImplementation(function (this: Fireball) {
            launches.push(this)
            return this
        })
        const plays = observePlays(creature)
        const row = LPC_SPRITESHEET_SHOOT_ANIMATION
        try {
            for (const variant of [1, 2]) {
                vi.spyOn(Phaser.Math.RND, "weightedPick").mockReturnValue(variant)
                const action = `attacking${variant}`
                const key = creatureAnimationKey(name, action, creature.facing)
                const frames = anims.get(key).frames
                expect(frames).toHaveLength(row.usedFramesPerRow)
                expect(creature.getAttackAnimationImpactFrame(action)).toBe(row.impactFrame)
                creature.startAttack()
                expect(plays.at(-1)?.key).toBe(key)
                for (let index = 1; index <= frames.length; index++) {
                    creature.emit("animationupdate", { key }, { index })
                    expect(fire).toHaveBeenCalledTimes(variant - Number(index < row.impactFrame))
                }
                expect(launches.at(-1)).toMatchObject({ x: creature.x, y: creature.y, owner: creature })
                creature.emit("animationcomplete")
            }
            expect(warning.mock.calls.flat().join(" ")).not.toContain("Missing creature animation")
            expect(anims.exists(creatureAnimationKey(name, "attacking", "down"))).toBe(false)
            expect(anims.exists(creatureAnimationKey(name, "casting", "down"))).toBe(visual === "atlas")

            fire.mockClear()
            creature.castAbility()
            expect(fire).not.toHaveBeenCalled()
            expect(scheduled).toHaveLength(5)
            for (const launch of scheduled) launch()
            expect(fire).toHaveBeenCalledTimes(scheduled.length)
            expect(launches.slice(-scheduled.length).every((shot) => shot.x === creature.x && shot.y === creature.y)).toBe(true)
        } finally {
            for (const projectile of launches) projectile.destroy()
        }
    })

    it("picks the legacy SVG or LPC visual only for the creatures chosen", () => {
        const legacy = new Set(["iago", "zombie", "ymir"])
        // Ymir, a character, goes back to its LPC character sheet (not the SVG one).
        const ymir = migratedCreatureVisual("ymir", legacy)
        expect(ymir).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
        expect(ymir).not.toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(ymir.textureKey).toBe("ymir")
        expect(migratedCreatureVisual("ymir", new Set())).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(migratedCreatureVisual("dranho", legacy)).toBeInstanceOf(JsonAtlasCreatureVisualDefinition)
        expect(migratedCreatureVisual("iago", legacy)).toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        const zombie = migratedCreatureVisual("zombie", legacy)
        expect(zombie).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
        expect(zombie).not.toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        expect(zombie.textureKey).toBe("zombie")
        const megumin = migratedCreatureVisual("megumin", new Set(["megumin"]))
        expect(megumin).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
        expect(megumin).not.toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
    })

    it("a legacy zombie plays the LPC rows again (no casting row) under the same keys", () => {
        CreatureVisualRegistry.register("zombie", migratedCreatureVisual("zombie", new Set(["zombie"])))
        const { scene, anims } = createCreatureScene()
        MonsterRegistry.create("zombie", scene)

        for (const animation of LPC_SPRITESHEET_ANIMATIONS) {
            for (const direction of directions) expect(anims.exists(creatureAnimationKey("zombie", animation.key, direction))).toBe(true)
        }
        expect(anims.exists(creatureAnimationKey("zombie", "casting", "down"))).toBe(false)
        expect(anims.get(creatureAnimationKey("zombie", "walking", "down")).frames).toHaveLength(LPC_SPRITESHEET_ANIMATIONS.find((entry) => entry.key === "walking")!.usedFramesPerRow)
    })

    it("a legacy Mordred plays his LPC character sheet again (no casting row) under the same keys", () => {
        const visual = migratedCreatureVisual("mordred", new Set(["mordred"]))
        expect(visual).toBeInstanceOf(SpritesheetCreatureVisualDefinition)
        expect(visual).not.toBeInstanceOf(SvgSpritesheetCreatureVisualDefinition)
        const spritesheet = vi.fn()
        visual.preload({ load: { spritesheet } } as unknown as Phaser.Scene)
        expect(spritesheet).toHaveBeenCalledWith("mordred", expect.stringMatching(/^spritesheets\/characters\/mordred\.png(?:\?|$)/), expect.any(Object))
        CreatureVisualRegistry.register("mordred", visual)
        const { scene, anims } = createCreatureScene()
        CharacterRegistry.create("mordred", scene, "mordred-legacy")

        for (const animation of LPC_SPRITESHEET_ANIMATIONS) {
            for (const direction of directions) expect(anims.exists(creatureAnimationKey("mordred", animation.key, direction))).toBe(true)
        }
        expect(anims.exists(creatureAnimationKey("mordred", "casting", "down"))).toBe(false)
    })

    it("reverting Mordred for good (removing his migration entry) loads the catalogue with his LPC sheet and legacy portrait", async () => {
        vi.resetModules()
        try {
            const fresh = await import("../../src/game/creature/visual/CreatureVisualMigration")
            const migrations = fresh.RIG_ATLAS_MIGRATIONS as RigAtlasMigration[]
            migrations.splice(
                migrations.findIndex((entry) => entry.name === "mordred"),
                1
            )

            const { CharacterRegistry: Registry } = await import("../../src/game/creature/CharacterRegistry")
            const { CreatureVisualRegistry: Visuals } = await import("../../src/game/creature/visual/CreatureVisualRegistry")
            const sheets = await import("../../src/game/creature/visual/SpritesheetCreatureVisualDefinition")
            const atlases = await import("../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition")

            const visual = Visuals.get("mordred")
            expect(visual).toBeInstanceOf(sheets.SpritesheetCreatureVisualDefinition)
            expect(visual).not.toBeInstanceOf(sheets.SvgSpritesheetCreatureVisualDefinition)
            const spritesheet = vi.fn()
            visual!.preload({ load: { spritesheet } } as unknown as Phaser.Scene)
            expect(spritesheet).toHaveBeenCalledWith("mordred", expect.stringMatching(/^spritesheets\/characters\/mordred\.png(?:\?|$)/), expect.any(Object))
            expect(fresh.characterPortraitPath("mordred", new Set())).toBe("portraits/mordred.webp")

            // The rest of the catalogue is untouched: same names, and the other migrations keep their atlas.
            expect(Registry.getAllRegistered()).toEqual(CharacterRegistry.getAllRegistered())
            for (const name of fresh.RIG_ATLAS_MIGRATIONS.filter((entry) => entry.kind === "character").map((entry) => entry.name)) {
                for (const visual of textureVisuals(Visuals.get(name))) expect(visual, name).toBeInstanceOf(atlases.JsonAtlasCreatureVisualDefinition)
            }
        } finally {
            vi.resetModules()
        }
    })

    it("preloads the Lizwan atlas and restores the original LPC texture on reversal", () => {
        const load = { atlas: vi.fn(), json: vi.fn(), spritesheet: vi.fn() }
        const scene = { load } as unknown as Phaser.Scene
        migratedCreatureVisual("lizwan", new Set()).preload(scene)
        expect(load.atlas).toHaveBeenCalledWith("lizwan", expect.stringMatching(/characters\/lizwan-rig\.png(?:\?|$)/), expect.stringMatching(/characters\/lizwan-rig\.json(?:\?|$)/))
        expect(load.json).toHaveBeenCalledWith("lizwan-atlas-data", expect.stringMatching(/characters\/lizwan-rig\.json(?:\?|$)/))
        migratedCreatureVisual("lizwan", new Set(["lizwan"])).preload(scene)
        expect(load.spritesheet).toHaveBeenCalledWith("lizwan", expect.stringMatching(/characters\/lizwan\.png(?:\?|$)/), expect.objectContaining({ frameWidth: 64 }))
    })

    it("Lizwan falls back to the default LPC visual and legacy portrait when its migration entry is removed", async () => {
        vi.resetModules()
        try {
            const fresh = await import("../../src/game/creature/visual/CreatureVisualMigration")
            const migrations = fresh.RIG_ATLAS_MIGRATIONS as RigAtlasMigration[]
            migrations.splice(
                migrations.findIndex((entry) => entry.name === "lizwan"),
                1
            )
            expect(fresh.rigAtlasMigration("lizwan")).toBeUndefined()

            const { CharacterRegistry: reloaded } = await import("../../src/game/creature/CharacterRegistry")
            const { CreatureVisualRegistry: visuals } = await import("../../src/game/creature/visual/CreatureVisualRegistry")
            const sheets = await import("../../src/game/creature/visual/SpritesheetCreatureVisualDefinition")
            expect(reloaded.has("lizwan")).toBe(true)

            const visual = visuals.get("lizwan")
            expect(visual).toBeInstanceOf(sheets.SpritesheetCreatureVisualDefinition)
            expect(visual).not.toBeInstanceOf(sheets.SvgSpritesheetCreatureVisualDefinition)
            const load = { atlas: vi.fn(), json: vi.fn(), spritesheet: vi.fn() }
            visual!.preload({ load } as unknown as Phaser.Scene)
            expect(load.atlas).not.toHaveBeenCalled()
            expect(load.spritesheet).toHaveBeenCalledWith("lizwan", expect.stringMatching(/characters\/lizwan\.png(?:\?|$)/), expect.objectContaining({ frameWidth: 64 }))
            expect(fresh.characterPortraitPath("lizwan", new Set())).toBe("portraits/lizwan.webp")
        } finally {
            vi.resetModules()
        }
    })

    it("a legacy Maximus loads the original LPC sheet and has no casting animation", () => {
        const visual = migratedCreatureVisual("maximus", new Set(["maximus"]))
        CreatureVisualRegistry.register("maximus", visual)
        const spritesheet = vi.fn()
        visual.preload({ load: { spritesheet } } as unknown as Phaser.Scene)
        expect(spritesheet).toHaveBeenCalledWith("maximus", expect.stringMatching(/^spritesheets\/characters\/maximus\.png(?:\?|$)/), expect.objectContaining({ frameWidth: 64 }))

        const { scene, anims } = createCreatureScene()
        build("maximus", scene)
        for (const direction of directions) {
            expect(anims.exists(creatureAnimationKey("maximus", "casting", direction))).toBe(false)
            for (const animation of LPC_SPRITESHEET_ANIMATIONS) expect(anims.exists(creatureAnimationKey("maximus", animation.key, direction))).toBe(true)
        }
    })

    it.each(["iago", "maximus", "mordred"])("a saved %s comes back identical with either visual: saves never store the visual", (name) => {
        const { scene } = createCreatureScene()
        const withAtlas = CharacterRegistry.create(name, scene, `${name}-save`) as Character
        withAtlas.levelUpTo(2)
        const dto = withAtlas.getDto()
        expect(Object.keys(dto).sort()).toEqual(["abilityDescription", "baseCritDamageMultiplier", "boardX", "boardY", "id", "items", "level", "name"])

        CreatureVisualRegistry.register(name, migratedCreatureVisual(name, new Set([name])))
        const { scene: reloaded } = createCreatureScene()
        const withLegacy = CharacterRegistry.create(name, reloaded, dto.id) as Character
        withLegacy.loadFromDto(dto)

        expect(withLegacy.getDto()).toEqual(dto)
    })
})
