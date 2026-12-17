import { EventEmitter } from "node:events"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { PAID_REROLL_COST } from "../../src/game/creature/character/StoreReroll"
import { isStoreRerollDisabled, shouldShowStoreReroll, subscribeStoreOpen } from "../../src/ui/GameStateButtons/storeRerollButton"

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

describe("store reroll button follows the store drawer", () => {
    it("hides when the store closes and returns when it opens again", () => {
        const bus = new EventEmitter()
        let storeOpen = true
        const cleanup = subscribeStoreOpen(bus, (open) => {
            storeOpen = open
        })

        expect(shouldShowStoreReroll("idle", storeOpen)).toBe(true)

        bus.emit("store-open-change", false)
        expect(shouldShowStoreReroll("idle", storeOpen)).toBe(false)

        bus.emit("store-open-change", true)
        expect(shouldShowStoreReroll("idle", storeOpen)).toBe(true)

        cleanup()
        expect(bus.listenerCount("store-open-change")).toBe(0)
        bus.emit("store-open-change", false)
        expect(storeOpen).toBe(true)
    })

    it("is fed by the drawer's open, close and toggle events and subscribed by the button", () => {
        const drawer = read("src/ui/CharacterStoreDrawer/CharacterStoreDrawer.tsx")
        const closeStore = drawer.slice(drawer.indexOf("const closeStore"), drawer.indexOf("const openStore"))
        const openStore = drawer.slice(drawer.indexOf("const openStore"), drawer.indexOf("const toggleStore"))
        const toggleStore = drawer.slice(drawer.indexOf("const toggleStore"), drawer.indexOf("useEffect("))

        expect(closeStore).toContain('EventBus.emit("store-open-change", false)')
        expect(openStore).toContain('EventBus.emit("store-open-change", true)')
        expect(toggleStore).toContain('EventBus.emit("store-open-change", !value)')

        const buttons = read("src/ui/GameStateButtons/GameStateButtons.tsx")
        expect(buttons).toContain("useEffect(() => subscribeStoreOpen(EventBus, setStoreOpen), [])")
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
        expect(source).toContain('aria-label="Atualizar loja"')
        // same group as fight, above the drawer while it is open
        expect(source).toContain("bottom: storeOpen ? { xs: 132, sm: 124 }")
        expect(source).toContain("zIndex: 2")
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
