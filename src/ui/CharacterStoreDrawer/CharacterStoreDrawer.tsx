import React, { useEffect, useState } from "react"
import { Box, SwipeableDrawer, useMediaQuery } from "@mui/material"
import { Game } from "../../game/scenes/Game"
import { StoreList } from "./StoreList"
import { EventBus } from "../../game/tools/EventBus"
import { usePlayerProgress } from "../hooks/usePlayerProgress"
import { StoreDrawerVisibility } from "./storeDrawerVisibility"

interface CharacterStoreDrawerProps {
    game: Game
}

const drawerBleeding = 50

export const CharacterStoreDrawer: React.FC<CharacterStoreDrawerProps> = ({ game }) => {
    const { playerGold } = usePlayerProgress()
    const isMobile = useMediaQuery("(orientation: portrait)")

    const [open, setOpen] = useState(true)
    const [visibility] = useState(() => new StoreDrawerVisibility(EventBus, setOpen))
    const { openStore, closeStore } = visibility

    useEffect(() => visibility.subscribe(), [visibility])
    useEffect(()=>{
        const paper=document.getElementById('arena-store')
        if(!paper) return
        const refresh=()=>EventBus.emit('arena-reframe')
        const observer=new ResizeObserver(refresh)
        observer.observe(paper)
        paper.addEventListener('transitionend',refresh)
        return ()=>{observer.disconnect();paper.removeEventListener('transitionend',refresh)}
    },[open])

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
                        id:'arena-store',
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
                </Box>
            </SwipeableDrawer>
        </Box>
    )
}
