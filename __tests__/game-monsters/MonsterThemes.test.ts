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
import { ENCOUNTER_CATALOG, ENCOUNTER_CATALOGS, LEGACY_ENCOUNTER_CATALOG, MonsterRegistry } from "../../src/game/creature/monsters/MonsterRegistry"
import { adventureOnly, towerMonsters } from "../../src/game/creature/monsters/MonsterRoster"
import type { Monster } from "../../src/game/creature/monsters/Monster"
import { dungeons, exclusiveTheme, type DungeonTheme } from "../../src/game/systems/Adventure/Dungeon/DungeonThemeRegistry"
import { themes as arenaThemes } from "../../src/game/systems/Arena/ArenaThemeRegistry"
import { arenas } from "../../src/game/systems/Arena/ArenaPresets"
import type { EncounterReplay } from "../../src/game/systems/Arena/ArenaDebugSession"
import { ItemRegistry } from "../../src/game/systems/Items/ItemRegistry"
import { restoreEncounter, type SavedEncounter } from "../../src/game/systems/Run/RunEncounter"
import { planFloorEncounter } from "../../src/game/tools/Encounter"
import { ENCOUNTER_BOSS_FLOOR_INTERVAL, isBossFloor } from "../../src/game/tools/EncounterPlan"
import { RNG } from "../../src/game/tools/RNG"
import { createCreatureScene } from "../support/creatureWorld"

void Game
afterEach(() => vi.restoreAllMocks())

const themes = Object.keys(dungeons) as DungeonTheme[]
const limits = arenas.map((arena) => arena.capacity.enemies)
const floors = Array.from({ length: ENCOUNTER_BOSS_FLOOR_INTERVAL * 6 }, (_, i) => i + 1)
const seeds = [1337, 1, 7, 42, 2026]
const exclusives = (theme: DungeonTheme) => [...adventureOnly].filter((name) => exclusiveTheme(name) === theme)
const names = (definitions: readonly { name: string }[]) => definitions.map((d) => d.name)

// Literal and ordered on purpose: a draw indexes these lists, so an older floor is only
// reproduced while neither the members nor their order change.
const frozen: Record<number, { normal: string[]; boss: string[] }> = {
    1: {
        normal: ["skeleton", "slime", "zombie", "demonic", "armored_skeleton", "skeleton_archer", "skeleton_assassin", "skeleton_necromancer", "skeleton_drainer", "skeleton_pyromancer", "skeleton_cryomancer"],
        boss: ["skeleton", "slime", "zombie", "demonic", "armored_skeleton", "skeleton_archer", "skeleton_assassin", "skeleton_necromancer", "skeleton_drainer", "skeleton_pyromancer", "skeleton_cryomancer"],
    },
    2: {
        normal: ["skeleton", "slime", "zombie", "demonic", "ice_elemental", "forest_wolf", "forest_spider", "armored_skeleton", "skeleton_archer", "skeleton_assassin", "skeleton_necromancer", "skeleton_drainer", "skeleton_pyromancer", "skeleton_cryomancer"],
        boss: ["skeleton", "slime", "zombie", "demonic", "ice_elemental", "glacial_guardian", "forest_wolf", "forest_spider", "ancient_ent", "skeleton_king", "armored_skeleton", "skeleton_archer", "skeleton_assassin", "skeleton_necromancer", "skeleton_drainer", "skeleton_pyromancer", "skeleton_cryomancer"],
    },
    3: {
        normal: ["skeleton", "slime", "zombie", "demonic", "ice_elemental", "forest_wolf", "forest_spider", "armored_skeleton", "skeleton_archer", "skeleton_assassin", "skeleton_necromancer", "skeleton_drainer", "skeleton_pyromancer", "skeleton_cryomancer", "infernal_brute", "wraith"],
        boss: ["skeleton", "slime", "zombie", "demonic", "ice_elemental", "glacial_guardian", "forest_wolf", "forest_spider", "ancient_ent", "skeleton_king", "armored_skeleton", "skeleton_archer", "skeleton_assassin", "skeleton_necromancer", "skeleton_drainer", "skeleton_pyromancer", "skeleton_cryomancer", "infernal_brute", "wraith", "archdemon", "lich"],
    },
    4: {
        normal: ["skeleton", "slime", "zombie", "demonic", "ice_elemental", "forest_wolf", "forest_spider", "armored_skeleton", "skeleton_archer", "skeleton_assassin", "skeleton_necromancer", "skeleton_drainer", "skeleton_pyromancer", "skeleton_cryomancer", "infernal_brute", "wraith", "celestial_sentinel", "solar_construct", "abyssal_crawler", "void_watcher"],
        boss: ["skeleton", "slime", "zombie", "demonic", "ice_elemental", "glacial_guardian", "forest_wolf", "forest_spider", "ancient_ent", "skeleton_king", "armored_skeleton", "skeleton_archer", "skeleton_assassin", "skeleton_necromancer", "skeleton_drainer", "skeleton_pyromancer", "skeleton_cryomancer", "infernal_brute", "wraith", "archdemon", "lich", "celestial_sentinel", "solar_construct", "abyssal_crawler", "void_watcher", "seraph", "devourer"],
    },
    5: {
        normal: ["skeleton", "slime", "zombie", "demonic", "ice_elemental", "forest_wolf", "forest_spider", "armored_skeleton", "skeleton_archer", "skeleton_assassin", "skeleton_necromancer", "skeleton_drainer", "skeleton_pyromancer", "skeleton_cryomancer", "infernal_brute", "wraith", "celestial_sentinel", "solar_construct", "abyssal_crawler", "void_watcher", "kobold_raider", "drake", "kobold_bomber"],
        boss: ["skeleton", "slime", "zombie", "demonic", "ice_elemental", "glacial_guardian", "forest_wolf", "forest_spider", "ancient_ent", "skeleton_king", "armored_skeleton", "skeleton_archer", "skeleton_assassin", "skeleton_necromancer", "skeleton_drainer", "skeleton_pyromancer", "skeleton_cryomancer", "infernal_brute", "wraith", "archdemon", "lich", "celestial_sentinel", "solar_construct", "abyssal_crawler", "void_watcher", "seraph", "devourer", "kobold_raider", "drake", "kobold_bomber", "elder_dragon"],
    },
}

describe("theme of the dungeon species", () => {
    it("covers every arena of the Tower", () => {
        expect([...themes].sort()).toEqual(arenaThemes.map((t) => t.id).sort())
    })

    it("every species outside the original Tower belongs to exactly one theme, with the matching Tower role", () => {
        const added = MonsterRegistry.definitions().filter((d) => !d.normal)
        expect(names(added).sort()).toEqual([...adventureOnly].sort())
        for (const { name, towerRole } of added) {
            const family = themes.filter((theme) => dungeons[theme].family.includes(name))
            const boss = themes.filter((theme) => dungeons[theme].boss === name)
            expect([...family, ...boss], name).toEqual([exclusiveTheme(name)])
            expect(towerRole, name).toBe(boss.length ? "boss" : "common")
        }
    })

    it("original monsters stay free of any theme, even inside a dungeon family", () => {
        expect(themes.some((theme) => dungeons[theme].family.some((name) => towerMonsters.includes(name)))).toBe(true)
        for (const name of [...towerMonsters, "unknown_species"]) expect(exclusiveTheme(name)).toBeUndefined()
    })
})

describe("current Tower catalog", () => {
    it.each(themes)("%s: candidates are the originals plus the species of the theme", (theme) => {
        const catalog = MonsterRegistry.encounterCatalog(theme)
        const { boss, family } = dungeons[theme]
        const members = (own: readonly string[]) => names(MonsterRegistry.definitions()).filter((name) => towerMonsters.includes(name) || own.includes(name))
        expect(names(catalog.normal)).toEqual(members(family))
        expect(names(catalog.boss)).toEqual(members([...family, boss]))
        expect(MonsterRegistry.encounterCatalog(theme, 999)).toEqual(catalog)
    })

    it.each(themes)("%s: no floor, size or seed draws a species of another theme", (theme) => {
        const allowed = new Set([...towerMonsters, ...exclusives(theme)])
        const seen = new Set<string>()
        for (const limit of limits) for (const seed of seeds) for (const floor of floors) {
            const plan = planFloorEncounter(floor, theme, seed, limit)
            for (const { name } of plan.monsters) {
                if (!allowed.has(name)) throw Error(`${name} em ${theme}: andar ${floor}, seed ${seed}, limite ${limit}`)
                if (!isBossFloor(floor)) expect(name).not.toBe(dungeons[theme].boss)
                seen.add(name)
            }
        }
        for (let floor = ENCOUNTER_BOSS_FLOOR_INTERVAL; floor <= ENCOUNTER_BOSS_FLOOR_INTERVAL * 300; floor += ENCOUNTER_BOSS_FLOOR_INTERVAL)
            seen.add(planFloorEncounter(floor, theme).monsters[0].name)
        expect([...seen].sort()).toEqual([...allowed].sort())
    })

    it("an arena without exclusive commons draws the ordinary floors of the original Tower", () => {
        const theme = "dark-dungeon"
        expect(exclusives(theme)).toEqual([dungeons[theme].boss])
        for (const floor of floors.filter((f) => !isBossFloor(f)))
            expect(planFloorEncounter(floor, theme)).toEqual(planFloorEncounter(floor, theme, 1337, undefined, LEGACY_ENCOUNTER_CATALOG))
    })
})

describe("previous Tower catalogs", () => {
    it.each([1, 2, 3, 4, 5])("catalog %i keeps its species and their order", (version) => {
        for (const theme of themes) {
            const catalog = MonsterRegistry.encounterCatalog(theme, version)
            expect(names(catalog.normal)).toEqual(frozen[version].normal)
            expect(names(catalog.boss)).toEqual(frozen[version].boss)
        }
    })

    it("draw the same floor in any arena", () => {
        for (const version of [1, 2, 3, 4, 5]) for (const floor of floors) {
            const plan = planFloorEncounter(floor, themes[0], 1337, 9, version)
            for (const theme of themes) expect(planFloorEncounter(floor, theme, 1337, 9, version)).toEqual(plan)
        }
    })
})

describe("floor of a run in the arena on screen", () => {
    const check = {
        hasMonster: (name: string) => MonsterRegistry.names().includes(name),
        hasItem: (key: string) => ItemRegistry.has(key),
        hasTrait: () => true,
        hasCatalog: (version: number) => (ENCOUNTER_CATALOGS as readonly number[]).includes(version),
    }
    const wolves = (floor: number): SavedEncounter => ({
        catalog: 5,
        floor,
        seed: 1337,
        limit: 9,
        monsters: [
            { name: "forest_wolf", scaleSteps: [1.4], items: ["sword"] },
            { name: "skeleton", scaleSteps: [], items: [] },
        ],
    })

    /** Loads `raw` as the saved encounter of `floor`, as Game.loadProgress does. */
    function run(theme: DungeonTheme, floor: number, raw?: unknown) {
        let batch: Monster[] = []
        const appearance = { theme, seed: 42 }
        const { scene } = createCreatureScene({
            floor,
            arenaDebug: { appearance },
            runArena: { definition: { capacity: { enemies: 9 } } },
            enemyTeam: { add: (m: Monster) => batch.push(m), augments: [] },
            resetFloor() {},
            handleAugmentsFloor() {},
            handleArtifactsFloor() {},
            handleEnemiesAugments() {},
            saveProgress() {},
        })
        const game = scene as unknown as {
            floor: number
            pendingEncounter?: unknown
            currentEncounter?: SavedEncounter
            encounterReplay?: EncounterReplay
            buildFloor(replay?: EncounterReplay): void
        }
        game.pendingEncounter = { floor, ...restoreEncounter(raw, floor, LEGACY_ENCOUNTER_CATALOG, check) }
        // The stub RNG has no stream state; the scene captures and restores one around replays.
        const rnd = Phaser.Math.RND as unknown as Record<string, unknown>
        if (!("state" in rnd)) {
            rnd.state = () => "stream"
            onTestFinished(() => void delete rnd.state)
        }
        const build = (replay?: EncounterReplay) => {
            batch = []
            game.buildFloor(replay)
            return batch.map((m) => m.name)
        }
        return { game, build, show: (next: DungeonTheme) => void (appearance.theme = next) }
    }
    const planned = (floor: number, theme: DungeonTheme, catalog?: number) => names(planFloorEncounter(floor, theme, 1337, 9, catalog).monsters)
    /** First ordinary floor where the current draw brings a species of the theme. */
    const themedFloor = (theme: DungeonTheme) => floors.find((f) => !isBossFloor(f) && planned(f, theme).some((name) => exclusiveTheme(name) === theme))!

    it("rebuilds a catalog 5 floor with a species of another theme, then draws the theme of the arena", () => {
        const theme = "infernal-throne"
        const floor = themedFloor(theme) - 1
        const saved = wolves(floor)
        const { game, build } = run(theme, floor, structuredClone(saved))
        const next = vi.spyOn(RNG.prototype, "next")
        const roll = vi.spyOn(ItemRegistry, "randomCompleted")
        expect(build()).toEqual(names(saved.monsters))
        expect(game.currentEncounter).toEqual(saved)
        expect(next).not.toHaveBeenCalled()
        expect(roll).not.toHaveBeenCalled()

        game.floor++
        expect(build()).toEqual(planned(floor + 1, theme))
        expect(game.currentEncounter).toMatchObject({ catalog: ENCOUNTER_CATALOG, floor: floor + 1 })
    })

    it("a save without a record or with an invalid one keeps the catalog it was drawn from", () => {
        const theme = "infernal-throne"
        const floor = floors.find((f) => JSON.stringify(planned(f, theme, 5)) !== JSON.stringify(planned(f, theme)))!
        const older = run(theme, floor)
        expect(older.build()).toEqual(planned(floor, theme, LEGACY_ENCOUNTER_CATALOG))
        expect(older.game.currentEncounter?.catalog).toBe(LEGACY_ENCOUNTER_CATALOG)

        const broken = run(theme, floor, { ...wolves(floor), monsters: [{ name: "gone", scaleSteps: [], items: [] }] })
        expect(broken.build()).toEqual(planned(floor, theme, 5))
        expect(broken.game.currentEncounter?.catalog).toBe(5)
    })

    it("changing the arena keeps the encounter already drawn; the next floor follows the arena on screen", () => {
        const floor = themedFloor("infernal-throne") - 1
        const { game, build, show } = run("forgotten-forest", floor, wolves(floor))
        const original = build()
        const replay = game.encounterReplay!

        show("infernal-throne")
        expect(build(replay)).toEqual(original)
        game.floor++
        expect(build()).toEqual(planned(floor + 1, "infernal-throne"))

        show("forgotten-forest")
        game.floor = floor
        expect(build(replay)).toEqual(original)
        expect(game.currentEncounter).toEqual(wolves(floor))
        game.floor++
        expect(build()).toEqual(planned(floor + 1, "forgotten-forest"))
    })
})
