import React from "react"
import { Box, IconButton, ThemeProvider, Tooltip } from "@mui/material"
import { useMuiTheme } from "./hooks/useMuiTheme"
import { useGameScene } from "./hooks/useGameScene"
import { PlayerAugments } from "./CharacterSheet/PlayerAugments"
import { Recount } from "./Recount/Recount"
import { Counters } from "./Counters/Counters"
import { CharacterDrawer } from "./CharacterSheet/CharacerDrawer"
import { Traits } from "./Traits/Traits"
import { GameMenu } from "./GameMenu/GameMenu"
import { ItemTooltip } from "./ItemTooltip"
import { ItemAnvilModal } from "./ItemAnvilModal/ItemAnvilModal"
import { DebugMenu } from "./DebugMenu/DebugMenu"
import { PerformancePanel } from "./DebugMenu/PerformancePanel"
import { Menu } from "@mui/icons-material"

export const Ui: React.FC = () => {
    const theme = useMuiTheme()
    const { game, generation } = useGameScene()

    return (
        <ThemeProvider theme={theme}>
            <Box
                sx={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    padding: { xs: 1, sm: 3, md: 5 },
                    paddingBottom: { xs: 10, sm: 12, md: 15 },
                    // border: "1px solid red",
                    pointerEvents: "none",
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 1,
                }}
            >
                {game && (
                    <React.Fragment key={generation}>
                        <Box sx={{ display: "flex", flexDirection: "column", height: 1, pointerEvents: "none", gap: 1 }}>
                            <ItemAnvilModal game={game} />
                            <PlayerAugments game={game} />
                            <DebugMenu game={game} />
                            <Traits game={game} />
                            <CharacterDrawer game={game} />
                        </Box>
                        <Box
                            sx={{
                                display: "flex",
                                flexDirection: "column",
                                alignItems: "flex-end",
                                marginLeft: "auto",
                                gap: 1,
                                // Keep the collapsed damage chart above the recruits in shallow landscape.
                                "@media (min-width: 620px) and (max-height: 220px)": {
                                    position: "absolute",
                                    top: 4,
                                    right: { sm: 24, md: 40 },
                                    gap: 0.5,
                                },
                            }}
                        >
                            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: { xs: 0.5, sm: 1 }, pointerEvents: "auto" }}>
                                <Counters game={game} />
                                <Tooltip title="Menu" placement="auto">
                                    <IconButton color="inherit" size="small" onClick={() => game.onPause()} aria-label="Open menu">
                                        <Menu fontSize="small" />
                                    </IconButton>
                                </Tooltip>
                            </Box>
                            <Recount game={game} />
                        </Box>

                        <GameMenu game={game} />

                        <ItemTooltip />
                    </React.Fragment>
                )}
                {game && <PerformancePanel game={game} />}
            </Box>
        </ThemeProvider>
    )
}
