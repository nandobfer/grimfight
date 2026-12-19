import { EventEmitter } from "node:events"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { PAID_REROLL_COST } from "../../src/game/creature/character/StoreReroll"
import { StoreDrawerVisibility } from "../../src/game/ui/Preparation/storeDrawerVisibility"
import { isStoreRerollDisabled, shouldShowStoreReroll, subscribeStoreOpen } from "../../src/game/ui/Preparation/storeRerollButton"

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

    it("hides when the shopkeeper closes the drawer and returns when it reopens", () => {
        const bus = new EventEmitter()
        let drawerOpen = true
        let buttonStoreOpen = true
        const drawer = new StoreDrawerVisibility(bus, (open) => {
            drawerOpen = open
        })
        const unsubscribeDrawer = drawer.subscribe()
        const unsubscribeButton = subscribeStoreOpen(bus, (open) => {
            buttonStoreOpen = open
        })

        // the shopkeeper (src/game/systems/Shopkeeper.ts) only emits toggle-store
        bus.emit("toggle-store")
        expect(drawerOpen).toBe(false)
        expect(shouldShowStoreReroll("idle", buttonStoreOpen)).toBe(false)

        bus.emit("toggle-store")
        expect(drawerOpen).toBe(true)
        expect(shouldShowStoreReroll("idle", buttonStoreOpen)).toBe(true)

        drawer.closeStore()
        expect(shouldShowStoreReroll("idle", buttonStoreOpen)).toBe(false)
        bus.emit("open-store")
        expect(shouldShowStoreReroll("idle", buttonStoreOpen)).toBe(true)

        drawer.closeStore()
        bus.emit("gamestate", "fighting")
        expect(drawerOpen).toBe(false)
        bus.emit("gamestate", "idle")
        expect(drawerOpen).toBe(true)
        expect(shouldShowStoreReroll("idle", buttonStoreOpen)).toBe(true)

        unsubscribeDrawer()
        unsubscribeButton()
        for (const event of ["toggle-store", "open-store", "gamestate", "store-open-change"]) {
            expect(bus.listenerCount(event)).toBe(0)
        }
    })

    it("is wired to the real drawer and button components", () => {
        expect(read("src/game/systems/Shopkeeper.ts")).toContain('EventBus.emit("toggle-store")')

        const hud=read("src/game/ui/Preparation/PreparationHud.ts")
        expect(hud).toContain('new StoreDrawerVisibility')
        expect(hud).toContain('shouldShowStoreReroll(')
        expect(hud).toContain('isStoreRerollDisabled(')
        expect(hud).toContain('store.shuffle(false)')
        expect(hud).toContain('Atualizar loja')
    })
    it("charges the shared paid reroll cost in the store", () => {
        const source = read("src/game/creature/character/CharacterStore.ts")

        expect(source).toContain("this.scene.playerGold - PAID_REROLL_COST")
        expect(source).not.toContain("playerGold - 2")
    })
})
