import { describe, expect, it, vi } from "vitest"
import {
    LEGACY_CREATURE_VISUALS_STORAGE_KEY,
    RIG_ATLAS_MIGRATIONS,
    characterPortraitPath,
    creatureVisualChoice,
    legacyPortraitPath,
    rigAtlasPaths,
    rigPortraitPath,
    rigAtlasMigration,
    loadLegacyCreatureVisuals,
    saveLegacyCreatureVisuals,
    type RigAtlasMigration,
} from "../../src/game/creature/visual/CreatureVisualMigration"
import { migratedCreatureVisual } from "../../src/game/creature/visual/migratedCreatureVisual"
import {
    canSwitchCreatureVisuals,
    creatureVisualSwitchMessage,
    legacyCreatureVisualsChanged,
    switchCreatureVisuals,
    type CreatureVisualSwitchHost,
} from "../../src/game/creature/visual/CreatureVisualSwitch"
import { RoundFlow, type RoundFlowHost, type RoundState } from "../../src/game/systems/Run/RoundFlow"
import { BattleTimer, defaultBattleTimerOptions } from "../../src/game/systems/BattleTimer"
import { GAME_RECORDS_KEY, RUN_STORAGE_KEYS } from "../../src/game/tools/RunStorage"
import { CREATURE_RIGS } from "../../scripts/creature-rig/creatures"
import { LEGACY_ATTACK_SHEETS } from "../../src/game/creature/visual/LegacyAttackSheets"
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

function memoryStorage(initial: Record<string, string> = {}) {
    const values = new Map(Object.entries(initial))
    return {
        values,
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => void values.set(key, value),
        removeItem: (key: string) => void values.delete(key),
    }
}

/** Scene side of the round cycle: the end of a battle resolves when `runDeferred` runs. */
function roundHost() {
    const deferred: Array<() => void> = []
    const scene = {
        state: "idle" as RoundState,
        timer: new BattleTimer(defaultBattleTimerOptions),
        victories: [] as boolean[],
        setState: (state: RoundState) => void (scene.state = state),
        battleTimer: () => scene.timer,
        applySpeed: () => undefined,
        updateTimerHud: () => undefined,
        prepareBattle: () => undefined,
        defer: (callback: () => void) => void deferred.push(callback),
        flushRoundTotals: () => undefined,
        isEnemyWiped: () => true,
        isPlayerWiped: () => false,
        roundResolved: () => undefined,
        onVictory: (fast: boolean) => void scene.victories.push(fast),
        onDefeat: () => undefined,
    }
    return { host: scene as typeof scene & RoundFlowHost, runDeferred: () => deferred.splice(0).forEach((callback) => callback()) }
}

function host(overrides: Partial<CreatureVisualSwitchHost> = {}) {
    const calls: string[] = []
    const value: CreatureVisualSwitchHost = {
        canPrepare: () => true,
        isDebugSessionActive: () => false,
        saveRun: () => {
            calls.push("saveRun")
            return true
        },
        ...overrides,
    }
    return { value, calls }
}

describe("creature visual migration list", () => {
    it.each([true, false])("loads all three Helyna textures from the same variant (legacy: %s)", (legacy) => {
        const storage = memoryStorage({ [LEGACY_CREATURE_VISUALS_STORAGE_KEY]: JSON.stringify(["druid_bear", "druid_cat", ...(legacy ? ["helyna"] : [])]) })
        const choice = loadLegacyCreatureVisuals(storage)
        expect(choice).toEqual(new Set(legacy ? ["helyna"] : []))
        const atlas = vi.fn()
        const spritesheet = vi.fn()
        const json = vi.fn()
        migratedCreatureVisual("helyna", choice).preload({ load: { atlas, spritesheet, json } } as unknown as Phaser.Scene)
        for (const name of ["helyna", "druid_bear", "druid_cat"]) {
            const paths = rigAtlasPaths({ name, kind: "character", legacy: "lpc" })
            const old = paths.legacyPath
            expect(paths.texturePath).not.toBe(old)
            if (legacy) expect(spritesheet).toHaveBeenCalledWith(name, expect.stringContaining(old), expect.any(Object))
            else {
                expect(atlas).toHaveBeenCalledWith(name, expect.stringContaining(paths.texturePath), expect.stringContaining(paths.atlasPath))
                expect(json).toHaveBeenCalledWith(`${name}-atlas-data`, expect.stringContaining(paths.atlasPath))
            }
        }
        expect(atlas).toHaveBeenCalledTimes(legacy ? 0 : 3)
        expect(spritesheet).toHaveBeenCalledTimes(legacy ? 3 : 0)
        expect(characterPortraitPath("helyna", choice)).toBe(legacy ? "portraits/helyna.webp" : "portraits/helyna-rig.webp")
    })

    it("registers Helyna and her forms through one visual definition", () => {
        const source = (file: string) => readFileSync(join(process.cwd(), `src/game/${file}`), "utf8")
        expect(source("creature/CharacterRegistry.ts")).toContain('register("helyna", Helyna, shapeshiftCharacterVisual("helyna", HELYNA_FORM_TEXTURES))')
        expect(source("creature/classes/Helyna.ts")).not.toMatch(/override extractAnimationsFromSpritesheet/)
        expect(source("scenes/Preloader.ts")).not.toMatch(/druid_(bear|cat)/)
    })

    it.each([
        ["dranho", "characters/dranho", "characters/dranho.svg"],
        ["iago", "characters/iago", "characters/iago.svg"],
        ["jadis", "characters/jadis-rig", "characters/jadis.png"],
        ["zombie", "monsters/zombie-rig", "monsters/zombie.png"],
        ["skeleton", "monsters/skeleton-rig", "monsters/skeleton.png"],
        ["laherce", "characters/laherce-rig", "characters/laherce.png"],
        ["maximus", "characters/maximus-rig", "characters/maximus.png"],
        ["dracula", "characters/dracula-rig", "characters/dracula.png"],
        ["lizwan", "characters/lizwan-rig", "characters/lizwan.png"],
        ["zairon", "characters/zairon-rig", "characters/zairon.png"],
        ["megumin", "characters/megumin-rig", "characters/megumin.png"],
        ["vania", "characters/vania-rig", "characters/vania.png"],
        ["helyna", "characters/helyna-rig", "characters/helyna.png"],
    ])("keeps %s's atlas paths separate from its legacy sheet", (name, base, legacy) => {
        const paths = rigAtlasPaths(rigAtlasMigration(name)!)
        expect(paths).toEqual({ texturePath: `spritesheets/${base}.png`, atlasPath: `spritesheets/${base}.json`, legacyPath: `spritesheets/${legacy}` })
        expect(paths.texturePath).not.toBe(paths.legacyPath)
    })

    it("lists the pilots, the migrated skeleton, Maximus and Megumin: characters and monsters, from SVG and LPC sheets", () => {
        expect(RIG_ATLAS_MIGRATIONS.map((migration) => migration.name)).toEqual(expect.arrayContaining(["dranho", "iago", "jadis", "zombie", "skeleton", "maximus", "megumin"]))
        expect(RIG_ATLAS_MIGRATIONS.find((migration) => migration.name === "maximus")).toMatchObject({ kind: "character", legacy: "lpc" })
        expect(RIG_ATLAS_MIGRATIONS.find((migration) => migration.name === "zombie")).toMatchObject({ kind: "monster", legacy: "lpc" })
        expect(RIG_ATLAS_MIGRATIONS.find((migration) => migration.name === "skeleton")).toMatchObject({ kind: "monster", legacy: "lpc" })
        expect(RIG_ATLAS_MIGRATIONS.find((migration) => migration.name === "ymir")).toEqual({ name: "ymir", kind: "character", legacy: "lpc" })
    })

    it("a character that replaced an LPC sheet shows its rig portrait on the atlas and its legacy portrait when chosen", () => {
        // Derived from the active list: a character reverted for good (entry removed) simply leaves it.
        const lpcCharacters = RIG_ATLAS_MIGRATIONS.filter((migration) => migration.kind === "character" && migration.legacy === "lpc")
        for (const { name } of lpcCharacters) {
            expect(characterPortraitPath(name, new Set())).toBe(rigPortraitPath(name))
            const legacy = loadLegacyCreatureVisuals(memoryStorage({ [LEGACY_CREATURE_VISUALS_STORAGE_KEY]: JSON.stringify([name]) }))
            expect(characterPortraitPath(name, legacy)).toBe(legacyPortraitPath(name))
            // Only the chosen character goes back.
            for (const other of RIG_ATLAS_MIGRATIONS.filter((migration) => migration.kind === "character" && migration.name !== name)) {
                expect(characterPortraitPath(other.name, legacy)).toBe(rigPortraitPath(other.name))
            }
        }
        // Never migrated (or reverted for good): always the legacy portrait.
        for (const name of ["chichi", "rodolfo"].filter((candidate) => !RIG_ATLAS_MIGRATIONS.some((migration) => migration.name === candidate))) {
            expect(characterPortraitPath(name, new Set())).toBe(legacyPortraitPath(name))
        }
    })

    it("uses the same choice for Megumin's visual and portrait", () => {
        for (const [legacy, choice, portrait] of [
            [new Set<string>(), "atlas", "megumin-rig.webp"],
            [new Set(["megumin"]), "legacy", "megumin.webp"],
        ] as const) {
            expect(creatureVisualChoice("megumin", legacy)).toBe(choice)
            expect(characterPortraitPath("megumin", legacy)).toBe(`portraits/${portrait}`)
        }
    })

    it("lists Mordred as a character replacing an LPC sheet (GRI-47)", () => {
        expect(RIG_ATLAS_MIGRATIONS.find((migration) => migration.name === "mordred")).toEqual({ name: "mordred", kind: "character", legacy: "lpc" })
    })

    it("lists Vania as a character migrated from an LPC sheet, and switches her back on her own (GRI-58)", () => {
        expect(RIG_ATLAS_MIGRATIONS.find((migration) => migration.name === "vania")).toEqual({ name: "vania", kind: "character", legacy: "lpc" })
        const storage = memoryStorage()
        saveLegacyCreatureVisuals(["vania"], storage)
        const legacy = loadLegacyCreatureVisuals(storage)
        expect(creatureVisualChoice("vania", legacy)).toBe("legacy")
        expect(creatureVisualChoice("dranho", legacy)).toBe("atlas")
        expect(characterPortraitPath("vania", legacy)).toBe("portraits/vania.webp")
        expect(characterPortraitPath("vania", new Set())).toBe("portraits/vania-rig.webp")
    })

    it("lists Dracula as a character replacing an LPC sheet (GRI-62)", () => {
        expect(RIG_ATLAS_MIGRATIONS.find((migration) => migration.name === "dracula")).toEqual({ name: "dracula", kind: "character", legacy: "lpc" })
    })

    it("never writes an atlas over the legacy visual the reversal plays, and the legacy file stays in public/", () => {
        for (const migration of RIG_ATLAS_MIGRATIONS) {
            const paths = rigAtlasPaths(migration)
            expect([paths.texturePath, paths.atlasPath], migration.name).not.toContain(paths.legacyPath)
            if (migration.legacy === "procedural") expect(paths.legacyPath).toBeUndefined()
            else expect(existsSync(join(process.cwd(), "public/assets", paths.legacyPath!)), paths.legacyPath).toBe(true)
            for (const file of [paths.texturePath, paths.atlasPath]) expect(existsSync(join(process.cwd(), "public/assets", file)), file).toBe(true)
        }
    })

    it("keeps SVG character atlases beside their sheet and puts LPC ones (characters and monsters) under <name>-rig", () => {
        expect(rigAtlasPaths({ name: "iago", kind: "character", legacy: "svg" })).toEqual({
            texturePath: "spritesheets/characters/iago.png",
            atlasPath: "spritesheets/characters/iago.json",
            legacyPath: "spritesheets/characters/iago.svg",
        })
        expect(rigAtlasPaths({ name: "mordred", kind: "character", legacy: "lpc" })).toEqual({
            texturePath: "spritesheets/characters/mordred-rig.png",
            atlasPath: "spritesheets/characters/mordred-rig.json",
            legacyPath: "spritesheets/characters/mordred.png",
        })
        expect(rigAtlasPaths({ name: "zombie", kind: "monster", legacy: "lpc" })).toEqual({
            texturePath: "spritesheets/monsters/zombie-rig.png",
            atlasPath: "spritesheets/monsters/zombie-rig.json",
            legacyPath: "spritesheets/monsters/zombie.png",
        })
    })

    it("the exporter writes every atlas where the game loads it and names the same legacy visual", () => {
        for (const entry of CREATURE_RIGS) {
            const paths = rigAtlasPaths({ name: entry.name, kind: entry.kind, legacy: entry.legacy.layout })
            expect({ texturePath: entry.texturePath, atlasPath: entry.atlasPath, legacyPath: entry.legacy.path }, entry.name).toEqual(paths)
        }
    })

    it("plays the atlas by default and the legacy visual only for the creatures chosen", () => {
        const storage = memoryStorage()
        expect(creatureVisualChoice("iago", loadLegacyCreatureVisuals(storage))).toBe("atlas")

        expect(saveLegacyCreatureVisuals(["iago"], storage)).toBe(true)
        const legacy = loadLegacyCreatureVisuals(storage)
        expect(creatureVisualChoice("iago", legacy)).toBe("legacy")
        expect(creatureVisualChoice("dranho", legacy)).toBe("atlas")
        expect(() => creatureVisualChoice("armored_skeleton", legacy)).toThrow(/not a creature migrated/)
    })

    it("drops unknown names and invalid data instead of failing", () => {
        expect(loadLegacyCreatureVisuals(memoryStorage({ [LEGACY_CREATURE_VISUALS_STORAGE_KEY]: "not json" }))).toEqual(new Set())
        expect(loadLegacyCreatureVisuals(memoryStorage({ [LEGACY_CREATURE_VISUALS_STORAGE_KEY]: JSON.stringify({ zombie: true }) }))).toEqual(new Set())
        expect(loadLegacyCreatureVisuals(memoryStorage({ [LEGACY_CREATURE_VISUALS_STORAGE_KEY]: JSON.stringify(["zombie", "armored_skeleton", 3]) }))).toEqual(new Set(["zombie"]))
        expect(loadLegacyCreatureVisuals(undefined)).toEqual(new Set())
        const throwing = { getItem: () => { throw new Error("blocked") } }
        expect(loadLegacyCreatureVisuals(throwing)).toEqual(new Set())
    })

    it("saving and loading is idempotent, and an empty choice removes the key", () => {
        const storage = memoryStorage()
        saveLegacyCreatureVisuals(["zombie", "iago", "zombie", "unknown"], storage)
        const first = storage.values.get(LEGACY_CREATURE_VISUALS_STORAGE_KEY)
        saveLegacyCreatureVisuals(loadLegacyCreatureVisuals(storage), storage)
        expect(storage.values.get(LEGACY_CREATURE_VISUALS_STORAGE_KEY)).toBe(first)
        expect(loadLegacyCreatureVisuals(storage)).toEqual(new Set(["iago", "zombie"]))

        saveLegacyCreatureVisuals([], storage)
        expect(storage.values.has(LEGACY_CREATURE_VISUALS_STORAGE_KEY)).toBe(false)
    })

    it("uses its own key, never one of the run keys", () => {
        expect([...RUN_STORAGE_KEYS, GAME_RECORDS_KEY]).not.toContain(LEGACY_CREATURE_VISUALS_STORAGE_KEY)
    })
})

describe("character portrait choice", () => {
    const none = new Set<string>()

    it("uses the Laherce portrait of the selected visual", () => {
        expect(characterPortraitPath("laherce", none)).toBe("portraits/laherce-rig.webp")
        expect(characterPortraitPath("laherce", new Set(["laherce"]))).toBe("portraits/laherce.webp")
    })

    it("shows the rig portrait while a migrated character plays its atlas", () => {
        expect(characterPortraitPath("dranho", none)).toBe("portraits/dranho-rig.webp")
        expect(characterPortraitPath("iago", none)).toBe("portraits/iago-rig.webp")
        expect(characterPortraitPath("lizwan", none)).toBe("portraits/lizwan-rig.webp")
        expect(characterPortraitPath("jadis", none)).toBe("portraits/jadis-rig.webp")
        expect(characterPortraitPath("mordred", none)).toBe("portraits/mordred-rig.webp")
        expect(characterPortraitPath("maximus", none)).toBe("portraits/maximus-rig.webp")
        expect(characterPortraitPath("dracula", none)).toBe("portraits/dracula-rig.webp")
        expect(characterPortraitPath("zairon", none)).toBe("portraits/zairon-rig.webp")
        expect(characterPortraitPath("zairon", new Set(["zairon"]))).toBe("portraits/zairon.webp")
        expect(characterPortraitPath("ymir", none)).toBe("portraits/ymir-rig.webp")
    })

    it("Ymir's legacy visual brings back his legacy portrait too (GRI-64)", () => {
        const legacy = loadLegacyCreatureVisuals(memoryStorage({ [LEGACY_CREATURE_VISUALS_STORAGE_KEY]: JSON.stringify(["ymir"]) }))
        expect(characterPortraitPath("ymir", legacy)).toBe("portraits/ymir.webp")
        expect(characterPortraitPath("dranho", legacy)).toBe("portraits/dranho-rig.webp")
    })

    // GRI-69: written for both states of the list, so reverting Fandral for good (removing his entry)
    // keeps this suite green with no other edit.
    it("Fandral (GRI-69, SVG sheet): atlas paths from an explicit entry, portrait of the selected visual with and without his entry", () => {
        const entry = { name: "fandral", kind: "character", legacy: "svg" } as const
        expect(rigAtlasPaths(entry)).toEqual({
            texturePath: "spritesheets/characters/fandral.png",
            atlasPath: "spritesheets/characters/fandral.json",
            legacyPath: "spritesheets/characters/fandral.svg",
        })
        const migrated = rigAtlasMigration("fandral")
        if (migrated) {
            expect(migrated).toEqual(entry)
            expect(creatureVisualChoice("fandral", none)).toBe("atlas")
        }
        expect(characterPortraitPath("fandral", none)).toBe(migrated ? "portraits/fandral-rig.webp" : "portraits/fandral.webp")
        expect(characterPortraitPath("fandral", new Set(["fandral"]))).toBe("portraits/fandral.webp")
        for (const path of ["spritesheets/characters/fandral.svg", "portraits/fandral.webp", "portraits/fandral-rig.webp"]) {
            expect(existsSync(join(process.cwd(), "public/assets", path)), path).toBe(true)
        }
    })

    it("Fandral (GRI-69): with his entry the atlas portrait shows, without it the legacy portrait, whatever the stored choice", () => {
        const list = RIG_ATLAS_MIGRATIONS as RigAtlasMigration[]
        const original = [...list]
        try {
            if (!rigAtlasMigration("fandral")) list.push({ name: "fandral", kind: "character", legacy: "svg" })
            expect(characterPortraitPath("fandral", none)).toBe("portraits/fandral-rig.webp")
            expect(characterPortraitPath("fandral", new Set(["fandral"]))).toBe("portraits/fandral.webp")

            list.splice(list.findIndex((migration) => migration.name === "fandral"), 1)
            expect(rigAtlasMigration("fandral")).toBeUndefined()
            expect(characterPortraitPath("fandral", none)).toBe("portraits/fandral.webp")
            expect(characterPortraitPath("fandral", new Set(["fandral"]))).toBe("portraits/fandral.webp")
            // A stored legacy choice for an unlisted creature is dropped, as for any unknown name.
            expect(loadLegacyCreatureVisuals(memoryStorage({ [LEGACY_CREATURE_VISUALS_STORAGE_KEY]: JSON.stringify(["fandral"]) })).has("fandral")).toBe(false)
        } finally {
            list.splice(0, list.length, ...original)
        }
        expect(RIG_ATLAS_MIGRATIONS).toEqual(original)
    })

    it("Dracula's legacy visual also brings back his legacy portrait (GRI-62)", () => {
        expect(characterPortraitPath("dracula", new Set(["dracula"]))).toBe("portraits/dracula.webp")
    })

    it("Jadis's legacy visual also brings back her legacy portrait (GRI-51)", () => {
        expect(characterPortraitPath("jadis", new Set(["jadis"]))).toBe("portraits/jadis.webp")
    })

    it("Mordred's legacy visual also brings back his legacy portrait", () => {
        expect(characterPortraitPath("mordred", new Set(["mordred"]))).toBe("portraits/mordred.webp")
    })

    it.each(LEGACY_ATTACK_SHEETS.map((sheet) => [sheet.creature, sheet] as const))(
        "%s (legacy attack sheet): rig portrait and atlas while migrated, legacy files kept for the reversal",
        (name, sheet) => {
            // Removing the entry from RIG_ATLAS_MIGRATIONS reverts it for good: legacy portrait, no other edit.
            const migrated = Boolean(rigAtlasMigration(name))
            expect(characterPortraitPath(name, none)).toBe(migrated ? `portraits/${name}-rig.webp` : `portraits/${name}.webp`)
            expect(characterPortraitPath(name, new Set([name]))).toBe(`portraits/${name}.webp`)
            if (migrated) expect(rigAtlasMigration(name)).toEqual({ name, kind: "character", legacy: "lpc" })
            expect(rigAtlasPaths({ name, kind: "character", legacy: "lpc" })).toEqual({
                texturePath: `spritesheets/characters/${name}-rig.png`,
                atlasPath: `spritesheets/characters/${name}-rig.json`,
                legacyPath: `spritesheets/characters/${name}.png`,
            })
            for (const path of [`spritesheets/characters/${name}.png`, sheet.path, `portraits/${name}.webp`]) {
                expect(existsSync(join(process.cwd(), "public/assets", path)), path).toBe(true)
            }
        }
    )

    it("shows the legacy portrait when the legacy visual was chosen in the debug menu", () => {
        const legacy = loadLegacyCreatureVisuals(memoryStorage({ [LEGACY_CREATURE_VISUALS_STORAGE_KEY]: JSON.stringify(["dranho", "maximus"]) }))
        expect(characterPortraitPath("dranho", legacy)).toBe("portraits/dranho.webp")
        expect(characterPortraitPath("maximus", legacy)).toBe("portraits/maximus.webp")
        expect(characterPortraitPath("lizwan", new Set(["lizwan"]))).toBe("portraits/lizwan.webp")
        expect(characterPortraitPath("iago", legacy)).toBe("portraits/iago-rig.webp")
    })

    it("keeps the usual portrait for characters without a rig, for monsters and for an empty name", () => {
        expect(characterPortraitPath("rodolfo", none)).toBe("portraits/rodolfo.webp")
        expect(characterPortraitPath("zombie", none)).toBe("portraits/zombie.webp")
        expect(() => characterPortraitPath("", none)).not.toThrow()
        expect(characterPortraitPath("", none)).toBe(legacyPortraitPath(""))
    })

    it("every migrated character has the portrait the exporter writes, and its legacy portrait stays for the reversal", () => {
        const characters = RIG_ATLAS_MIGRATIONS.filter((migration) => migration.kind === "character")
        expect(characters.length).toBeGreaterThan(0)
        for (const { name } of characters) {
            const path = characterPortraitPath(name, new Set())
            expect(path).toBe(rigPortraitPath(name))
            expect(CREATURE_RIGS.find((entry) => entry.name === name)?.portraitPath).toBe(path)
            expect(existsSync(join(process.cwd(), "public/assets", path)), path).toBe(true)
            expect(existsSync(join(process.cwd(), "public/assets", legacyPortraitPath(name))), legacyPortraitPath(name)).toBe(true)
        }
    })

    it("CharacterAvatar takes its image from the portrait choice of the page load", () => {
        const source = readFileSync(join(process.cwd(), "src/ui/CharacterSheet/CharacterAvatar.tsx"), "utf8")
        expect(source).toContain("characterPortraitPath(props.name)")
        expect(source).not.toContain("portraits/${props.name}.webp")
        expect(source).not.toContain("loadLegacyCreatureVisuals")
    })

    it("sprites and portraits keep the choice read when the page loaded, even if another tab changes it before the first avatar", async () => {
        const storage = memoryStorage()
        vi.resetModules()
        vi.stubGlobal("localStorage", storage)
        try {
            const migration = await import("../../src/game/creature/visual/CreatureVisualMigration")
            // The registries register the sprites first (atlas for Dranho).
            expect(migration.creatureVisualChoice("dranho", migration.pageLegacyCreatureVisuals())).toBe("atlas")

            // Another tab switches Dranho to the legacy visual; this page has not reloaded.
            storage.setItem(LEGACY_CREATURE_VISUALS_STORAGE_KEY, JSON.stringify(["dranho"]))
            expect(migration.loadLegacyCreatureVisuals().has("dranho")).toBe(true)

            // The first avatar rendered afterwards still matches the registered sprite.
            expect(migration.characterPortraitPath("dranho")).toBe(migration.rigPortraitPath("dranho"))
            expect(migration.creatureVisualChoice("dranho", migration.pageLegacyCreatureVisuals())).toBe("atlas")
        } finally {
            vi.unstubAllGlobals()
            vi.resetModules()
        }
    })

    it("the registries and the avatar read the same page-load choice", () => {
        const sprite = readFileSync(join(process.cwd(), "src/game/creature/visual/migratedCreatureVisual.ts"), "utf8")
        expect(sprite).toMatch(/legacy: ReadonlySet<string> = pageLegacyCreatureVisuals\(\)/)
        const migration = readFileSync(join(process.cwd(), "src/game/creature/visual/CreatureVisualMigration.ts"), "utf8")
        expect(migration).toMatch(/characterPortraitPath\(name: string, legacy: ReadonlySet<string> = pageLegacyCreatureVisuals\(\)\)/)
    })
})

describe("switching visuals from the debug menu", () => {
    it("only between rounds and without a debug session", () => {
        expect(canSwitchCreatureVisuals({ canPrepare: () => true, isDebugSessionActive: () => false })).toBe(true)
        expect(canSwitchCreatureVisuals({ canPrepare: () => false, isDebugSessionActive: () => false })).toBe(false)
        expect(canSwitchCreatureVisuals({ canPrepare: () => true, isDebugSessionActive: () => true })).toBe(false)
    })

    it("refuses in the idle frame of a battle whose outcome is still pending, and allows it once resolved", () => {
        const { host: scene, runDeferred } = roundHost()
        const flow = new RoundFlow(scene)
        flow.start()
        flow.requestEnd()
        expect(scene.state).toBe("idle")

        const storage = memoryStorage()
        const { value, calls } = host({ canPrepare: () => flow.canPrepare() })
        const reload = vi.fn()
        expect(switchCreatureVisuals(value, ["zombie"], { storage, reload })).toBe("refused")
        expect(calls).toEqual([])
        expect(reload).not.toHaveBeenCalled()
        expect(storage.values.has(LEGACY_CREATURE_VISUALS_STORAGE_KEY)).toBe(false)

        runDeferred()
        expect(scene.victories).toEqual([true])
        expect(switchCreatureVisuals(value, ["zombie"], { storage, reload })).toBe("reloading")
        expect(reload).toHaveBeenCalledOnce()
    })

    it("saves the run, stores the choice and reloads, in that order, without touching run keys", () => {
        const storage = memoryStorage({ progress: "{\"floor\":7}" })
        const order: string[] = []
        const { value } = host({
            saveRun: () => {
                order.push(`saveRun:${storage.values.has(LEGACY_CREATURE_VISUALS_STORAGE_KEY)}`)
                return true
            },
        })
        const reload = vi.fn(() => order.push(`reload:${storage.values.get(LEGACY_CREATURE_VISUALS_STORAGE_KEY)}`))

        expect(switchCreatureVisuals(value, ["zombie"], { storage, reload })).toBe("reloading")
        expect(order).toEqual(["saveRun:false", 'reload:["zombie"]'])
        expect(storage.values.get("progress")).toBe("{\"floor\":7}")
    })

    it("keeps the session when the run was not saved: no choice stored, no reload, a message for the player", () => {
        const storage = memoryStorage({ [LEGACY_CREATURE_VISUALS_STORAGE_KEY]: JSON.stringify(["iago"]) })
        const { value } = host({ saveRun: () => false })
        const reload = vi.fn()

        const result = switchCreatureVisuals(value, [], { storage, reload })

        expect(result).toBe("run-not-saved")
        expect(reload).not.toHaveBeenCalled()
        expect(storage.values.get(LEGACY_CREATURE_VISUALS_STORAGE_KEY)).toBe(JSON.stringify(["iago"]))
        expect(creatureVisualSwitchMessage(result)).toBeTruthy()
    })

    it("does not reload when the choice itself can't be stored", () => {
        const storage = { ...memoryStorage(), setItem: () => { throw new DOMException("full", "QuotaExceededError") } }
        const reload = vi.fn()
        expect(switchCreatureVisuals(host().value, ["zombie"], { storage, reload })).toBe("choice-not-saved")
        expect(reload).not.toHaveBeenCalled()
    })

    it("refuses during a round, during a debug session or when nothing changed: nothing saved, no reload", () => {
        const storage = memoryStorage({ [LEGACY_CREATURE_VISUALS_STORAGE_KEY]: JSON.stringify(["iago"]) })
        for (const overrides of [{ canPrepare: () => false }, { isDebugSessionActive: () => true }]) {
            const { value, calls } = host(overrides)
            const reload = vi.fn()
            expect(switchCreatureVisuals(value, ["zombie"], { storage, reload })).toBe("refused")
            expect(calls).toEqual([])
            expect(reload).not.toHaveBeenCalled()
        }
        const { value, calls } = host()
        const reload = vi.fn()
        expect(legacyCreatureVisualsChanged(["iago"], storage)).toBe(false)
        expect(switchCreatureVisuals(value, ["iago"], { storage, reload })).toBe("unchanged")
        expect(calls).toEqual([])
        expect(reload).not.toHaveBeenCalled()
        expect(storage.values.get(LEGACY_CREATURE_VISUALS_STORAGE_KEY)).toBe(JSON.stringify(["iago"]))
    })
})
