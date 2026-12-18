import { indexCreatureRigs, characterPortraitPath, creatureRig, CREATURE_RIG_CATALOG } from "../../src/game/creature/visual/CreatureRigCatalog"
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
import { Knight } from "../../src/game/creature/classes/Maximus"
import { MagicShieldFx } from "../../src/game/fx/MagicShieldFx"
import type { Creature } from "../../src/game/creature/Creature"
import type { Character } from "../../src/game/creature/character/Character"
import { CharacterRegistry } from "../../src/game/creature/CharacterRegistry"
import { MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import type { Monster } from "../../src/game/creature/monsters/Monster"
import { creatureAnimationKey } from "../../src/game/creature/visual/CreatureAnimationLibrary"
import { CreatureVisualRegistry } from "../../src/game/creature/visual/CreatureVisualRegistry"
import { Dot } from "../../src/game/objects/StatusEffect/Dot"
import type { Helyna } from "../../src/game/creature/classes/Helyna"
import { ShapeshiftCreatureVisualDefinition } from "../../src/game/creature/visual/ShapeshiftCreatureVisualDefinition"
import { getJsonAtlasImpactFrames, type JsonAtlasData } from "../../src/game/creature/visual/JsonAtlasAnimation"
import { JsonAtlasCreatureVisualDefinition } from "../../src/game/creature/visual/JsonAtlasCreatureVisualDefinition"
import { Fireball } from "../../src/game/objects/Projectile/Fireball"
import { createCreatureScene } from "../support/creatureWorld"
import type { FakeAnimationManager } from "../support/fakeAnimationManager"
import { textureVisuals } from "../support/textureVisuals"

void Game

const directions = ["up", "left", "down", "right"] as const
const actions = ["idle", "walking", "attacking1", "attacking2", "casting"] as const
// Helyna (GRI-56) shapeshifts: her registered visual carries three atlases and has its own tests below.
describe("rig catalog", () => {
    it("matches both registries in both directions and covers every form", () => {
        const catalog = CREATURE_RIG_CATALOG
        expect(new Set(catalog.map(entry => entry.name)).size).toBe(catalog.length)
        expect(new Set(catalog.map(entry => entry.texturePath)).size).toBe(catalog.length)
        expect(catalog.filter(entry => entry.kind === "character" && !entry.formOf).map(entry => entry.name).sort()).toEqual(CharacterRegistry.getAllRegistered().sort())
        expect(catalog.filter(entry => entry.kind === "monster").map(entry => entry.name).sort()).toEqual(MonsterRegistry.names().sort())
        expect(creatureRig("helyna").forms).toEqual(["druid_bear", "druid_cat"])
        for (const entry of catalog) {
            if (entry.formOf) expect(creatureRig(entry.formOf).forms).toContain(entry.name)
            for (const form of entry.forms) expect(creatureRig(form).formOf).toBe(entry.name)
            if (entry.kind === "monster" || entry.formOf) expect(characterPortraitPath(entry.name)).toBeUndefined()
            else expect(characterPortraitPath(entry.name)).toBe(`portraits/${entry.name}-rig.webp`)
            expect(atlasOf(entry.name).meta).not.toHaveProperty("legacy")
        }
    })

    it("rejects unknown, misclassified or standalone form entries", () => {
        const first = creatureRig("dranho")
        expect(() => indexCreatureRigs([first, first])).toThrow(/Duplicate/)
        expect(() => indexCreatureRigs([{ ...first, portraitPath: undefined }])).toThrow(/portrait/)
        expect(() => indexCreatureRigs([{ ...first, atlasPath: "missing.json" }])).toThrow(/atlas paths/)
        expect(() => indexCreatureRigs([creatureRig("helyna")])).toThrow(/druid_bear/)
        expect(() => creatureRig("unknown")).toThrow("unknown")
        expect(characterPortraitPath("unknown")).toBeUndefined()
        expect(() => CreatureVisualRegistry.registerRig("slime", "character")).toThrow("slime")
        expect(() => CreatureVisualRegistry.registerRig("druid_bear", "character")).toThrow("druid_bear")
    })

    it.each([undefined, "{", JSON.stringify([...CREATURE_RIG_CATALOG.map(entry => entry.name), "unknown"])])("preloads exactly the catalog independently of browser preferences (%#)", async preference => {
        const getItem = vi.fn((key: string) => key === "legacy-creature-visuals" ? preference ?? null : null)
        vi.resetModules()
        vi.stubGlobal("localStorage", { getItem, setItem: vi.fn() })
        try {
            // Reproduce boot order, including registration at module evaluation time.
            await import("../../src/game/scenes/Game")
            const { CharacterRegistry } = await import("../../src/game/creature/CharacterRegistry")
            const { MonsterRegistry } = await import("../../src/game/creature/monsters/MonsterRegistry")
            const { characterPortraitPath } = await import("../../src/game/creature/visual/CreatureRigCatalog")
            const paths: string[] = []
            const scene = { load: { atlas: (_: string, png: string, json: string) => paths.push(png.split("?")[0], json.split("?")[0]), json: vi.fn() } } as unknown as Phaser.Scene
            CharacterRegistry.preloadVisuals(scene)
            MonsterRegistry.preloadVisuals(scene)
            expect(paths.sort()).toEqual(CREATURE_RIG_CATALOG.flatMap(entry => [entry.texturePath, entry.atlasPath]).sort())
            for (const name of CharacterRegistry.getAllRegistered()) expect(characterPortraitPath(name)).toBe(`portraits/${name}-rig.webp`)
            expect(getItem).not.toHaveBeenCalledWith("legacy-creature-visuals")
        } finally {
            vi.unstubAllGlobals()
            vi.resetModules()
        }
    })
})

const pilots = CREATURE_RIG_CATALOG.filter((entry) => !entry.forms.length && !entry.formOf).map((entry) => entry.name)

function atlasOf(name: string): JsonAtlasData {
    const texture = creatureRig(name)
    return JSON.parse(readFileSync(join(process.cwd(), "public/assets", texture.atlasPath), "utf8")) as JsonAtlasData
}

function build(name: string, scene: Game): Creature {
    if (creatureRig(name).kind === "monster") return MonsterRegistry.create(name, scene)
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
        expect(visual?.initialFrame).toBe("idle_down_0")
        expect(atlasOf(name).frames["idle_down_0"].sourceSize).toEqual({ w: 64, h: 64 })
    })

    it("all creatures fight in one game: every animation exists, keys never collide, repeats add nothing", () => {
        const { scene, anims } = createCreatureScene()
        const roster = [...pilots, "helyna"]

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

    it.each(CREATURE_RIG_CATALOG.filter((entry) => entry.kind === "monster").map((entry) => entry.name))(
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

    it("switches as one visual family", () => {
        expect(registered).toBeInstanceOf(ShapeshiftCreatureVisualDefinition)
        const { scene, anims } = createCreatureScene()
        const helyna = build("helyna", scene) as Helyna
        helyna.refreshStats()
        const scale = helyna.scale
        const texture = vi.fn(() => helyna)
        Object.assign(helyna, { setTexture: texture })
        const plays = observePlays(helyna)
        const shift = Reflect.get(helyna, "shapeshift").bind(helyna) as (form: string, multiplier: number) => void
        const revert = Reflect.get(helyna, "returnToHuman").bind(helyna) as () => void
        const switchFrame = "idle_down_0"
        const created = anims.createCalls
        build("helyna", scene)
        expect(anims.createCalls).toBe(created)

        for (const name of ["helyna", "druid_bear", "druid_cat"]) {
            for (const action of actions) for (const direction of directions) {
                expect(anims.exists(creatureAnimationKey(name, action, direction))).toBe(true)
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
            const declared = getJsonAtlasImpactFrames(atlasOf(key)).get(action)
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

    it.each(["atlas"])("Demonic's %s attacks launch one Fireball on the shooting impact", (visual) => {
        const name = "demonic"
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
        const row = { frameCount: 13, impactFrame: 9 }
        try {
            for (const variant of [1, 2]) {
                vi.spyOn(Phaser.Math.RND, "weightedPick").mockReturnValue(variant)
                const action = `attacking${variant}`
                const key = creatureAnimationKey(name, action, creature.facing)
                const frames = anims.get(key).frames
                expect(frames).toHaveLength(row.frameCount)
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
