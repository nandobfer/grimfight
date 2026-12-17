import type { GameState } from "../../game/scenes/Game"
import { PAID_REROLL_COST } from "../../game/creature/character/StoreReroll"

/** The reroll sits beside "fight": only while preparing and with the store open. */
export const shouldShowStoreReroll = (gameState: GameState, storeOpen: boolean) => gameState === "idle" && storeOpen

/** Same gate as the store: no paid reroll during combat or without enough gold. */
export const isStoreRerollDisabled = (gameState: GameState, playerGold: number, cost = PAID_REROLL_COST) =>
    gameState === "fighting" || playerGold < cost
