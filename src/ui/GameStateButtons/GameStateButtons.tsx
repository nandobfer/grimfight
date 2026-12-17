import React, { useEffect, useState } from "react"
import { Box, Button, IconButton } from "@mui/material"
import { Refresh } from "@mui/icons-material"
import { Game, GameState } from "../../game/scenes/Game"
import { EventBus } from "../../game/tools/EventBus"
import { PAID_REROLL_COST } from "../../game/creature/character/StoreReroll"
import { usePlayerProgress } from "../hooks/usePlayerProgress"
import { GoldCoin } from "../components/GoldCoin"
import { isStoreRerollDisabled, shouldShowStoreReroll } from "./storeRerollButton"

interface GameStateButtonsProps {
    game: Game
}

export const GameStateButtons: React.FC<GameStateButtonsProps> = (props) => {
    const [gameState, setGameState] = useState(props.game.state)
    const [storeOpen, setStoreOpen] = useState(true)
    const { playerGold } = usePlayerProgress()
    const rerollDisabled = isStoreRerollDisabled(gameState, playerGold)

    const onPlayClick = () => {
        // same gate as Space: debug sessions (soak, crowd scenario) start their own rounds
        props.game.requestStartRound()
    }

    const onRerollClick = () => {
        props.game.playerTeam.store.shuffle(false)
    }

    useEffect(() => {
        const handler = (state: GameState) => setGameState(state)
        EventBus.on("gamestate", handler)

        return () => {
            EventBus.off("gamestate", handler)
        }
    }, [])

    useEffect(() => {
        const handler = (open: boolean) => setStoreOpen(open)
        EventBus.on("store-open-change", handler)

        return () => {
            EventBus.off("store-open-change", handler)
        }
    }, [])

    return (
        <Box
            sx={{
                position: "absolute",
                left: "50%",
                bottom: storeOpen ? { xs: 132, sm: 124 } : { xs: 16, sm: 24 },
                transform: "translateX(-50%)",
                zIndex: 2,
                pointerEvents: "auto",
                display: "flex",
                flexDirection: "row",
                alignItems: "center",
                gap: 1,
                height: "min-content",
                transition: "bottom 180ms ease",
            }}
        >
            {gameState === "idle" && (
                <Button variant="outlined" onClick={onPlayClick} color="error" sx={{ alignSelf: "center" }}>
                    fight
                </Button>
            )}
            {shouldShowStoreReroll(gameState, storeOpen) && (
                <Box
                    sx={{
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        filter: rerollDisabled ? "grayscale(100%)" : undefined,
                    }}
                >
                    <IconButton color="primary" onClick={onRerollClick} disabled={rerollDisabled} aria-label="Atualizar loja">
                        <Refresh />
                    </IconButton>
                    <GoldCoin quantity={PAID_REROLL_COST} fontSize={10} size={6} />
                </Box>
            )}
        </Box>
    )
}
