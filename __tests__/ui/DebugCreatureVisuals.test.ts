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

    it("follows the round state and disables the switches outside idle or during a debug session", () => {
        expect(panel).toContain("useGameState(game.state)")
        expect(panel).toContain("canSwitchCreatureVisuals(")
        expect(panel).toMatch(/disabled=\{!switchable\}/)
        expect(panel).toMatch(/disabled=\{!switchable \|\| !changed\}/)
    })

    it("applies through the pure switch: saves the team and the progress, then reloads the page", () => {
        expect(panel).toContain("switchCreatureVisuals(")
        expect(panel).toMatch(/saveRun: \(\) => \{\s*game\.playerTeam\.saveCurrentCharacters\(\)\s*game\.saveProgress\(\)\s*\}/)
        expect(panel).toContain("reload: () => window.location.reload()")
        expect(panel).not.toContain("localStorage")
    })
})
