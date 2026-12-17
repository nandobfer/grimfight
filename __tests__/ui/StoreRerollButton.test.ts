import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { PAID_REROLL_COST } from "../../src/game/creature/character/StoreReroll"
import { isStoreRerollDisabled, shouldShowStoreReroll } from "../../src/ui/GameStateButtons/storeRerollButton"

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8")

describe("store reroll button rules", () => {
    it("shows only while idle with the store open", () => {
        expect(shouldShowStoreReroll("idle", true)).toBe(true)
        expect(shouldShowStoreReroll("idle", false)).toBe(false)
        expect(shouldShowStoreReroll("fighting", true)).toBe(false)
        expect(shouldShowStoreReroll("fighting", false)).toBe(false)
    })

    it("is disabled during combat or without enough gold for the paid reroll", () => {
        expect(isStoreRerollDisabled("fighting", PAID_REROLL_COST * 10)).toBe(true)
        expect(isStoreRerollDisabled("idle", PAID_REROLL_COST - 1)).toBe(true)
        expect(isStoreRerollDisabled("idle", PAID_REROLL_COST)).toBe(false)
    })
})

describe("store reroll button placement", () => {
    it("sits beside the fight button, gated by the pure rules", () => {
        const source = read("src/ui/GameStateButtons/GameStateButtons.tsx")

        expect(source).toContain('from "./storeRerollButton"')
        expect(source).toContain("shouldShowStoreReroll(gameState, storeOpen) &&")
        expect(source).toContain("isStoreRerollDisabled(gameState, playerGold)")
        expect(source).toContain("store.shuffle(false)")
        expect(source).toContain("<Refresh />")
        expect(source).toContain("<GoldCoin quantity={PAID_REROLL_COST}")
        expect(source).toContain('flexDirection: "row"')
        expect(source).toContain('"store-open-change"')
    })

    it("is no longer inside the store drawer", () => {
        const source = read("src/ui/CharacterStoreDrawer/CharacterStoreDrawer.tsx")

        expect(source).not.toContain("Refresh")
        expect(source).not.toContain("shuffle(")
        expect(source).not.toContain("GoldCoin")
    })

    it("charges the shared paid reroll cost in the store", () => {
        const source = read("src/game/creature/character/CharacterStore.ts")

        expect(source).toContain("this.scene.playerGold - PAID_REROLL_COST")
        expect(source).not.toContain("playerGold - 2")
    })
})
