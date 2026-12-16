import { describe, expect, it, vi } from "vitest"
import {
    LEGACY_CREATURE_VISUALS_STORAGE_KEY,
    RIG_ATLAS_MIGRATIONS,
    characterPortraitPath,
    creatureVisualChoice,
    legacyPortraitPath,
    legacyVisualPath,
    rigAtlasPaths,
    rigPortraitPath,
    loadLegacyCreatureVisuals,
    saveLegacyCreatureVisuals,
} from "../../src/game/creature/visual/CreatureVisualMigration"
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
import { migratedCreatureVisual } from "../../src/game/creature/visual/migratedCreatureVisual"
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
    it("lists the pilots and the migrated skeleton: characters and monsters, from SVG and LPC sheets", () => {
        expect(RIG_ATLAS_MIGRATIONS.map((migration) => migration.name)).toEqual(expect.arrayContaining(["dranho", "iago", "zombie", "skeleton"]))
        expect(RIG_ATLAS_MIGRATIONS.find((migration) => migration.name === "zombie")).toMatchObject({ kind: "monster", legacy: "lpc" })
        expect(RIG_ATLAS_MIGRATIONS.find((migration) => migration.name === "skeleton")).toMatchObject({ kind: "monster", legacy: "lpc" })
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

    it("lists Dracula as the first character migrated from an LPC sheet (GRI-62)", () => {
        expect(RIG_ATLAS_MIGRATIONS.find((migration) => migration.name === "dracula")).toEqual({ name: "dracula", kind: "character", legacy: "lpc" })
    })

    it("uses its own key, never one of the run keys", () => {
        expect([...RUN_STORAGE_KEYS, GAME_RECORDS_KEY]).not.toContain(LEGACY_CREATURE_VISUALS_STORAGE_KEY)
    })
})

describe("rig atlas paths (GRI-62)", () => {
    it("never writes an atlas over the legacy sheet it replaced, for SVG characters, LPC characters and LPC monsters", () => {
        const cases = [
            ["dranho", "character", "svg"],
            ["dracula", "character", "lpc"],
            ["zombie", "monster", "lpc"],
        ] as const
        const written = new Set<string>()
        for (const [name, kind, legacy] of cases) {
            const paths = rigAtlasPaths(name, kind, legacy)
            const legacyPath = legacyVisualPath(name, kind, legacy)
            expect(paths.texturePath, name).not.toBe(legacyPath)
            expect(paths.atlasPath, name).not.toBe(legacyPath)
            expect(paths.texturePath.replace(/\.png$/, ".json"), name).toBe(paths.atlasPath)
            written.add(paths.texturePath)
        }
        expect(written.size).toBe(cases.length)
        // An LPC character keeps its legacy PNG next to the `-rig` atlas, like the monsters.
        expect(rigAtlasPaths("dracula", "character", "lpc").texturePath).toBe("spritesheets/characters/dracula-rig.png")
        expect(legacyVisualPath("dracula", "character", "lpc")).toBe("spritesheets/characters/dracula.png")
    })

    it("the exporter writes every atlas where the game factory loads it, and names the legacy sheet the reversal plays", () => {
        for (const entry of CREATURE_RIGS) {
            const migration = RIG_ATLAS_MIGRATIONS.find((candidate) => candidate.name === entry.name)!
            expect(rigAtlasPaths(entry.name, migration.kind, migration.legacy), entry.name).toEqual({ texturePath: entry.texturePath, atlasPath: entry.atlasPath })
            expect(entry.legacy.path, entry.name).toBe(legacyVisualPath(entry.name, migration.kind, migration.legacy))

            const visual = migratedCreatureVisual(entry.name, new Set())
            const loaded: string[] = []
            visual.preload({ load: { atlas: (_key: string, texture: string, atlas: string) => loaded.push(texture, atlas), json: () => undefined } } as unknown as Phaser.Scene)
            expect(loaded.map((path) => path.split("?")[0]), entry.name).toEqual([entry.texturePath, entry.atlasPath])
        }
    })
})

describe("character portrait choice", () => {
    const none = new Set<string>()

    it("shows the rig portrait while a migrated character plays its atlas", () => {
        expect(characterPortraitPath("dranho", none)).toBe("portraits/dranho-rig.webp")
        expect(characterPortraitPath("iago", none)).toBe("portraits/iago-rig.webp")
        expect(characterPortraitPath("dracula", none)).toBe("portraits/dracula-rig.webp")
    })

    it("shows the legacy portrait when the legacy visual was chosen in the debug menu", () => {
        const legacy = loadLegacyCreatureVisuals(memoryStorage({ [LEGACY_CREATURE_VISUALS_STORAGE_KEY]: JSON.stringify(["dranho"]) }))
        expect(characterPortraitPath("dranho", legacy)).toBe("portraits/dranho.webp")
        expect(characterPortraitPath("iago", legacy)).toBe("portraits/iago-rig.webp")
        expect(characterPortraitPath("dracula", new Set(["dracula"]))).toBe("portraits/dracula.webp")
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
