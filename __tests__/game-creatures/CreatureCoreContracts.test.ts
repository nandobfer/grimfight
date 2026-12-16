import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { join } from "node:path"

// The Creature behavior itself is exercised with real units in CreatureCombatFlow,
// CreatureEquipmentCycles, CreaturePresentation and CreatureMixedRound; the pure rules in
// CreatureDamage and CreatureFacing. This file only guards the module documentation.

const contextPath = join(process.cwd(), "aicontext/game-creature-core.md")

describe("Creature core aicontext", () => {
    it("documents stable Creature contracts and its components without numeric balance values", () => {
        const context = readFileSync(contextPath, "utf8")

        for (const heading of [
            "### Creature",
            "### Components",
            "### Construction",
            "### Stats And Refresh",
            "### Modifiers",
            "### Channeling And Locks",
            "### Targeting And Movement",
            "### Facing And Animation",
            "### Combat",
            "### Damage Healing And Shield",
            "### Mana And Casting",
            "### Resource Modes",
            "### Death And Wipe",
            "### Items",
            "### Auras And Status Effects",
            "### UI And FX",
            "### Update Loop",
            "### Validation",
        ]) {
            expect(context).toContain(heading)
        }

        expect(context).not.toMatch(/[0-9]/)
        expect(context).not.toContain("%")
    })

    it("lists every component file with the responsibility it took from Creature", () => {
        const context = readFileSync(contextPath, "utf8")

        for (const component of [
            "CreatureAttributes",
            "CreatureEquipment",
            "CreatureStatus",
            "CreatureTargeting",
            "CreatureCombat",
            "CreatureDamage",
            "CreatureAnimator",
            "CreatureFacing",
            "CreatureHud",
            "CreatureGlow",
        ]) {
            expect(context).toContain(`\`${component}\``)
        }
    })
})
