import type { GameState } from "../../game/scenes/Game"
import { PAID_REROLL_COST } from "../../game/creature/character/StoreReroll"

/** The reroll sits beside "fight": only while preparing and with the store open. */
export const shouldShowStoreReroll = (gameState: GameState, storeOpen: boolean) => gameState === "idle" && storeOpen

/** Minimal emitter surface, so the store open/close sync runs without Phaser in tests. */
export interface StoreOpenEmitter {
    on(event: string, listener: (open: boolean) => void): unknown
    off(event: string, listener: (open: boolean) => void): unknown
}

/** Follows the store drawer as it opens and closes; returns the cleanup. */
export const subscribeStoreOpen = (bus: StoreOpenEmitter, onChange: (open: boolean) => void) => {
    const handler = (open: boolean) => onChange(open)
    bus.on("store-open-change", handler)

    return () => {
        bus.off("store-open-change", handler)
    }
}

/** Same gate as the store: no paid reroll during combat or without enough gold. */
export const isStoreRerollDisabled = (gameState: GameState, playerGold: number, cost = PAID_REROLL_COST) =>
    gameState === "fighting" || playerGold < cost
