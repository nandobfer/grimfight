import React, { useEffect, useState } from "react"
import { Box, IconButton, SwipeableDrawer, useMediaQuery } from "@mui/material"
import { Game, GameState } from "../../game/scenes/Game"
import { StoreList } from "./StoreList"
import { Refresh } from "@mui/icons-material"
import { EventBus } from "../../game/tools/EventBus"
import { usePlayerProgress } from "../hooks/usePlayerProgress"
import { GoldCoin } from "../components/GoldCoin"
import { useGameState } from "../hooks/useGameState"

interface CharacterStoreDrawerProps {
    game: Game
}

const drawerBleeding = 50

export const CharacterStoreDrawer: React.FC<CharacterStoreDrawerProps> = ({ game }) => {
    const { playerGold } = usePlayerProgress()
    const isMobile = useMediaQuery("(orientation: portrait)")

    const [open, setOpen] = useState(true)
    const rerollDisabled = useGameState(game.state) === "fighting" || playerGold < 2

    const closeStore = () => {
        EventBus.emit("store-open-change", false)
        setOpen(false)
    }

    const shuffle = () => {
        game.playerTeam.store.shuffle(false)
    }

    const openStore = () => {
        EventBus.emit("store-open-change", true)
        setOpen(true)
    }

    const toggleStore = () => {
        setOpen((value) => {
            EventBus.emit("store-open-change", !value)
            return !value
        })
    }

    useEffect(() => {
        const handler = (state: GameState) => {
            if (state === "idle") {
                openStore()
            }
        }

        EventBus.on("gamestate", handler)
        EventBus.on("open-store", openStore)
        EventBus.on("toggle-store", toggleStore)

        return () => {
            EventBus.off("gamestate", handler)
            EventBus.off("open-store", openStore)
            EventBus.off("toggle-store", toggleStore)
        }
    }, [])

    return (
        <Box sx={{ display: "contents" }}>
            {/* <Button
                variant="contained"
                onClick={toggleStore}
                sx={{ pointerEvents: "auto", marginTop: "auto", width: 100 }}
                disabled={gamestate === "fighting"}
            >
                Loja
            </Button> */}
            <SwipeableDrawer
                open={open}
                onOpen={openStore}
                onClose={closeStore}
                anchor="bottom"
                variant="persistent"
                keepMounted
                swipeAreaWidth={drawerBleeding}
                disableSwipeToOpen={false}
                ModalProps={{ keepMounted: true }}
                slotProps={{
                    paper: {
                        elevation: 1,
                        sx: {
                            width: isMobile ? "100vw" : "65vw",
                            // height: "20vh",
                            bgcolor: "background.default",
                            overflow: "visible",
                            margin: "0 auto",
                            flexDirection: "column",
                            pointerEvents: "auto",
                        },
                    },
                }}
            >
                {/* <Paper
                    sx={{
                        position: "absolute",
                        visibility: "visible",
                        width: isMobile ? "100vw" : "65vw",
                        top: -drawerBleeding,
                        height: drawerBleeding,
                        borderRadius: 0,
                        borderTopLeftRadius: 10,
                        borderTopRightRadius: 10,
                        flexDirection: "column",
                    }}
                >
                    <BenchList game={game} />
                </Paper>

                <Divider /> */}
                <Box sx={{ width: 1 }}>
                    <StoreList game={game} playerGold={playerGold} />
                    <Box sx={{ flexDirection: "column", alignItems: "center" }}>
                        {/* <IconButton color="primary" onClick={closeStore}>
                            <Close />
                        </IconButton> */}
                        <Box
                            sx={{
                                flexDirection: "column",
                                alignItems: "center",
                                filter: rerollDisabled ? "grayscale(100%)" : undefined,
                                flex: 1,
                            }}
                        >
                            <IconButton color="primary" onClick={shuffle} disabled={rerollDisabled} sx={{}}>
                                <Refresh />
                            </IconButton>
                            <GoldCoin quantity={2} fontSize={10} size={6} />
                        </Box>
                    </Box>
                </Box>
            </SwipeableDrawer>
        </Box>
    )
}
