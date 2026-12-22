import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest"

const phaser = await vi.hoisted(async () => {
    const { createPhaserRuntimeStub } = await import("../support/phaserRuntimeStub")
    const runtime = createPhaserRuntimeStub()
    ;(globalThis as Record<string, unknown>).Phaser = runtime
    return { runtime }
})
vi.mock("phaser", () => new Proxy({ __esModule: true }, {
    get: (target, key) => (key === "default" ? phaser.runtime : key in target ? Reflect.get(target, key) : phaser.runtime[key]),
    has: () => true,
}))

import { Game } from "../../src/game/scenes/Game"
import { ENCOUNTER_CATALOG, LEGACY_ENCOUNTER_CATALOG, MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { MonsterDefinition } from "../../src/game/creature/monsters/MonsterDefinition"
import { generateEncounter, planFloorEncounter } from "../../src/game/tools/Encounter"
import { ENCOUNTER_BOSS_FLOOR_INTERVAL, isBossFloor, planEncounter } from "../../src/game/tools/EncounterPlan"
import { RNG } from "../../src/game/tools/RNG"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { createCreatureScene } from "../support/creatureWorld"
import type { Monster } from "../../src/game/creature/monsters/Monster"
import { dungeons, exclusiveTheme, type DungeonTheme } from "../../src/game/systems/Adventure/Dungeon/DungeonThemeRegistry"
import type { EncounterReplay } from "../../src/game/systems/Arena/ArenaDebugSession"

void Game
afterEach(() => vi.restoreAllMocks())

const added = ['kobold_raider','drake','kobold_bomber', "celestial_sentinel", "solar_construct", "abyssal_crawler", "void_watcher"]
const addedBosses = ['elder_dragon', "seraph", "devourer"]
const commons = ["ice_elemental", "forest_wolf", "forest_spider", "infernal_brute", "wraith", ...added]
const bosses = ["skeleton_king", "glacial_guardian", "ancient_ent", "archdemon", "lich", ...addedBosses]
const themes = Object.keys(dungeons) as DungeonTheme[]
const theme = "forgotten-forest"
const arenaDebug = (theme: DungeonTheme) => ({ appearance: { theme, seed: 1 } })
const names = (definitions: readonly { name: string }[]) => definitions.map((d) => d.name)

describe("Tower encounter catalogs", () => {
    it("adds the dungeon commons to every draw and the dungeon bosses to boss floors only", () => {
        const legacy = names(MonsterRegistry.normalDefinitions())
        const normal = names(MonsterRegistry.encounterDefinitions())
        const boss = names(MonsterRegistry.bossDefinitions())
        expect(normal).toEqual(expect.arrayContaining([...legacy, ...commons]))
        expect(normal).toHaveLength(legacy.length + commons.length)
        for (const name of bosses) expect(normal).not.toContain(name)
        expect(boss).toEqual(expect.arrayContaining([...normal, ...bosses]))
        expect(boss).toHaveLength(normal.length + bosses.length)
        expect(names(MonsterRegistry.towerDefinitions())).toEqual(boss)
        // Registration order is kept: the draw stays deterministic for a seed.
        const all = names(MonsterRegistry.definitions())
        expect(boss).toEqual(all.filter((name) => boss.includes(name)))
    })

    it("replays catalog 2 without the four new species", () => {
        const previous = MonsterRegistry.encounterCatalog(theme, 2)
        const fourth = MonsterRegistry.encounterCatalog(theme, 4)
        expect(names(fourth.boss)).toEqual(names(MonsterRegistry.bossDefinitions()).filter(n=>!['kobold_raider', 'drake', 'kobold_bomber', 'elder_dragon'].includes(n)))
        const third = MonsterRegistry.encounterCatalog(theme, 3)
        expect(names(third.normal)).toEqual(names(MonsterRegistry.encounterDefinitions()).filter(n => !added.includes(n)))
        expect(names(third.boss)).toEqual(names(MonsterRegistry.bossDefinitions()).filter(n => ![...added,...addedBosses].includes(n)))
        expect(names(previous.normal)).toEqual(names(third.normal).filter(n => n !== 'infernal_brute' && n !== 'wraith'))
        expect(names(previous.boss)).toEqual(names(third.boss).filter(n => !['infernal_brute','wraith','archdemon','lich'].includes(n)))
    })

    it("keeps the legacy catalog identical to the original Tower monsters", () => {
        const legacy = MonsterRegistry.encounterCatalog(theme, LEGACY_ENCOUNTER_CATALOG)
        expect(legacy.normal).toEqual(MonsterRegistry.normalDefinitions())
        expect(legacy.boss).toEqual(MonsterRegistry.normalDefinitions())
    })

    it("draws the legacy plan exactly as the old single list did", () => {
        for (let floor = 1; floor <= ENCOUNTER_BOSS_FLOOR_INTERVAL * 3; floor++) {
            const viaCatalog = planFloorEncounter(floor, theme, 1337, 9, LEGACY_ENCOUNTER_CATALOG)
            const viaList = planEncounter(floor, new RNG((floor * 1103515245 + 1337) >>> 0), MonsterRegistry.normalDefinitions(), 9)
            expect(viaCatalog).toEqual(viaList)
        }
    })

    it("draws each new species in deterministic runs, never a dungeon boss on ordinary floors", () => {
        const seen = new Set<string>()
        for (const theme of themes) for (let floor = 1; floor <= 400; floor++) {
            for (const seed of [1337, 7]) {
                const plan = planFloorEncounter(floor, theme, seed, 9)
                expect(planFloorEncounter(floor, theme, seed, 9)).toEqual(plan)
                for (const monster of plan.monsters) {
                    seen.add(monster.name)
                    if (!isBossFloor(floor)) expect(bosses).not.toContain(monster.name)
                }
                if (isBossFloor(floor)) expect(plan.monsters).toHaveLength(1)
            }
        }
        for (const name of [...commons, ...bosses]) expect(seen).toContain(name)
    })

    it.each([7, 9, 12])("respects the arena cap of %i in every theme", (limit) => {
        for (const theme of themes) for (let floor = 1; floor <= 120; floor++) expect(planFloorEncounter(floor, theme, 1337, limit).monsters.length).toBeLessThanOrEqual(limit)
    })

    it("plans without building any combatant", () => {
        const create = vi.spyOn(MonsterRegistry, "create")
        for (let floor = 1; floor <= 40; floor++) planFloorEncounter(floor, theme, 1337, 9)
        expect(create).not.toHaveBeenCalled()
    })

    it("builds the species of every theme with the planned CR and scale", () => {
        const found = new Set<string>()
        for (const theme of themes) {
            const { scene } = createCreatureScene({ arenaDebug: arenaDebug(theme) })
            const pending = new Set([...commons, ...bosses].filter((name) => exclusiveTheme(name) === theme))
            for (let floor = 1; floor <= 400 && pending.size; floor++) {
                const plan = planFloorEncounter(floor, theme, 1337, 9)
                if (!plan.monsters.some((m) => pending.has(m.name))) continue
                const { monsters } = generateEncounter(scene, floor, 1337, 9)
                expect(names(monsters)).toEqual(names(plan.monsters))
                monsters.forEach((monster, index) => {
                    if (!pending.delete(monster.name)) return
                    found.add(monster.name)
                    expect(monster.baseScale).toBeCloseTo(plan.monsters[index].baseScale, 9)
                    expect(monster.boss).toBe(plan.isBoss)
                })
                for (const monster of monsters) monster.destroy()
            }
        }
        expect([...found].sort()).toEqual([...commons, ...bosses].sort())
    })

    it("caps the growth of the dungeon bosses the same way in plan and instance", () => {
        const king = MonsterRegistry.definition("skeleton_king") as MonsterDefinition
        expect(king.maxScale).toBeGreaterThan(0)
        const rng = new RNG(3)
        const plan = planEncounter(ENCOUNTER_BOSS_FLOOR_INTERVAL * 40, rng, [king])
        expect(plan.monsters[0].baseScale).toBeLessThanOrEqual(king.maxScale!)
        const { scene } = createCreatureScene()
        const live = MonsterRegistry.create("skeleton_king", scene)
        live.makeBoss(plan.monsters[0].bossTargetCR!)
        expect(live.baseScale).toBeCloseTo(plan.monsters[0].baseScale, 9)
        live.destroy()
    })

    it("load, open the arena preview and return: the restored encounter keeps its monsters and items", () => {
        const floor = ENCOUNTER_BOSS_FLOOR_INTERVAL
        const { scene: source } = createCreatureScene({ arenaDebug: arenaDebug(theme) })
        const saved = generateEncounter(source, floor, 1337, 9).record
        expect(saved.monsters.some((m) => m.items.length > 0)).toBe(true)

        const added: Monster[][] = []
        let batch: Monster[] = []
        const { scene } = createCreatureScene({
            floor,
            arenaDebug: arenaDebug(theme),
            runArena: { definition: { capacity: { enemies: 9 } } },
            enemyTeam: { add: (m: Monster) => batch.push(m), augments: [] },
            resetFloor() {},
            handleAugmentsFloor() {},
            handleArtifactsFloor() {},
            handleEnemiesAugments() {},
            saveProgress() {},
        })
        const game = scene as unknown as Game & { pendingEncounter?: unknown; buildFloor(replay?: EncounterReplay): void; encounterReplay?: EncounterReplay }
        const build = (replay?: EncounterReplay) => {
            batch = []
            game.buildFloor(replay)
            added.push(batch)
        }
        // The stub RNG has no stream state; the scene captures and restores one around replays.
        const rnd = Phaser.Math.RND as unknown as Record<string, unknown>
        const hadState = "state" in rnd
        if (!hadState) rnd.state = () => "stream"
        onTestFinished(() => {
            if (!hadState) delete rnd.state
        })
        const roll = vi.spyOn(ItemRegistry, "randomCompleted")
        // Loading the save: the record of its own floor is pending.
        game.pendingEncounter = { floor, catalog: saved.catalog, encounter: structuredClone(saved), changed: false }
        build()
        // The preview session keeps the replay of the original floor and rebuilds it on return.
        const replay = game.encounterReplay!
        expect(replay.saved).toEqual(saved)
        build(replay)
        expect(roll).not.toHaveBeenCalled()
        const describe = (monsters: Monster[]) => monsters.map((m) => [m.name, [...m.items].map((i) => i.key)])
        const expected = saved.monsters.map((m) => [m.name, m.items.map((i) => (typeof i === "string" ? i : i.key))])
        expect(describe(added[0])).toEqual(expected)
        expect(describe(added[1])).toEqual(expected)
    })

    it("advance a floor in the preview, return, save and reload: the run keeps the original encounter", () => {
        const floor = ENCOUNTER_BOSS_FLOOR_INTERVAL
        const { scene: source } = createCreatureScene({ arenaDebug: arenaDebug(theme) })
        const saved = generateEncounter(source, floor, 1337, 9).record
        let batch: Monster[] = []
        const { scene } = createCreatureScene({
            floor,
            arenaDebug: arenaDebug(theme),
            runArena: { definition: { capacity: { enemies: 9 } } },
            enemyTeam: { add: (m: Monster) => batch.push(m), augments: [] },
            resetFloor() {},
            handleAugmentsFloor() {},
            handleArtifactsFloor() {},
            handleEnemiesAugments() {},
            saveProgress() {},
        })
        const game = scene as unknown as Game & {
            floor: number
            pendingEncounter?: unknown
            currentEncounter?: typeof saved
            buildFloor(replay?: EncounterReplay): void
            encounterReplay?: EncounterReplay
        }
        const rnd = Phaser.Math.RND as unknown as Record<string, unknown>
        const hadState = "state" in rnd
        if (!hadState) rnd.state = () => "stream"
        onTestFinished(() => {
            if (!hadState) delete rnd.state
        })
        const build = (replay?: EncounterReplay) => {
            batch = []
            game.buildFloor(replay)
            return batch.map((m) => [m.name, [...m.items].map((i) => i.key)])
        }
        game.pendingEncounter = { floor, catalog: saved.catalog, encounter: structuredClone(saved), changed: false }
        const original = build()
        const replay = game.encounterReplay!
        // In the preview the player wins and the next floor is drawn, replacing the scene's record.
        game.floor = floor + 1
        build()
        expect(game.currentEncounter?.floor).toBe(floor + 1)
        // Back to the run: the original floor is rebuilt from the replay.
        game.floor = floor
        expect(build(replay)).toEqual(original)
        // What the next save writes (`getProgress` keeps the record of the active floor only).
        expect(game.currentEncounter?.floor).toBe(floor)
        expect(game.currentEncounter).toEqual(saved)
        // Reload: the persisted record is the pending encounter of the loaded floor.
        const persisted = JSON.parse(JSON.stringify(game.currentEncounter))
        game.pendingEncounter = { floor, catalog: persisted.catalog, encounter: persisted, changed: false }
        const roll = vi.spyOn(ItemRegistry, "randomCompleted")
        expect(build()).toEqual(original)
        expect(roll).not.toHaveBeenCalled()
    })

    it("records the encounter it built and rebuilds it without any draw", () => {
        const { scene } = createCreatureScene({ arenaDebug: arenaDebug(theme) })
        let floor = 1
        while (!planFloorEncounter(floor, theme, 1337, 9).monsters.some((m) => commons.includes(m.name))) floor++
        const built = generateEncounter(scene, floor, 1337, 9)
        expect(built.record).toMatchObject({ catalog: ENCOUNTER_CATALOG, floor, seed: 1337, limit: 9 })
        expect(built.record.monsters.map((m) => m.name)).toEqual(built.monsters.map((m) => m.name))
        built.record.monsters.forEach((saved, index) => expect(saved.items).toHaveLength(built.monsters[index].items.size))

        const roll = vi.spyOn(ItemRegistry, "randomCompleted")
        const next = vi.spyOn(RNG.prototype, "next")
        const rebuilt = generateEncounter(scene, floor, 1337, 9, false, { saved: built.record })
        expect(roll).not.toHaveBeenCalled()
        expect(next).not.toHaveBeenCalled()
        expect(rebuilt.record).toEqual(built.record)
        rebuilt.monsters.forEach((monster, index) => {
            const original = built.monsters[index]
            expect(monster.name).toBe(original.name)
            expect(monster.maxHealth).toBeCloseTo(original.maxHealth, 6)
            expect(monster.baseScale).toBeCloseTo(original.baseScale, 9)
            expect([...monster.items].map((i) => i.key)).toEqual([...original.items].map((i) => i.key))
        })
    })
})
