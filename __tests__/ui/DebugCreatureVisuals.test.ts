import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"

// Source contract of the debug switch that plays the rig atlas pilots with their legacy visual
// (GRI-36). The rules (idle only, save before reload, own storage key) live in the pure
// CreatureVisualSwitch / CreatureVisualMigration modules, tested on their own.
const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8")
const panel = read("src/ui/DebugMenu/DebugCreatureVisuals.tsx")

describe("debug menu: legacy visual of the rig atlas pilots", () => {
    it("is part of the debug menu and knows when a soak or crowd session owns the run", () => {
        const menu = read("src/ui/DebugMenu/DebugMenu.tsx")
        expect(menu).toContain("<DebugCreatureVisuals game={game} debugSessionRunning={soakRunning} />")
    })

    it("lists the migrated creatures from the migration list, not a hard-coded set", () => {
        expect(panel).toContain("RIG_ATLAS_MIGRATIONS.map(")
        expect(panel).toContain("loadLegacyCreatureVisuals()")
        expect(panel).not.toMatch(/\"(dranho|iago|zombie)\"/)
    })

    it("enables the switches only while the player can prepare (not in the idle frame before the outcome)", () => {
        expect(panel).toContain("useGameState(game.state)")
        expect(panel).toContain("canSwitchCreatureVisuals({ canPrepare: () => game.canPrepare()")
        expect(panel).not.toMatch(/state === "idle"/)
        // re-checked after the round resolution, with the listener removed on unmount
        expect(panel).toContain("game.events.on(ROUND_RESOLVED_EVENT, onResolved)")
        expect(panel).toContain("game.events.off(ROUND_RESOLVED_EVENT, onResolved)")
        expect(panel).toMatch(/disabled=\{!switchable\}/)
        expect(panel).toMatch(/disabled=\{!switchable \|\| !changed\}/)
    })

    it("applies through the pure switch: one confirmed save of the run, then the reload; failures are shown", () => {
        expect(panel).toContain("switchCreatureVisuals(")
        expect(panel).toContain("canPrepare: () => game.canPrepare(),")
        expect(panel).toContain("saveRun: () => game.saveRunBeforeReload()")
        expect(panel).toContain("reload: () => window.location.reload()")
        expect(panel).toContain("setMessage(creatureVisualSwitchMessage(result))")
        expect(panel).not.toContain("localStorage")

        const game = read("src/game/scenes/Game.ts")
        expect(game).toMatch(/saveRunBeforeReload\(\): boolean \{\s*if \(!this\.canPrepare\(\)\) return false\s*return this\.runPersistence\.persist\(\(\) => \{\s*(?:\/\/[^\n]*\s*)?const characters = this\.playerTeam\.saveCurrentCharacters\(\)\s*this\.saveProgress\(characters\)/)
    })
})
