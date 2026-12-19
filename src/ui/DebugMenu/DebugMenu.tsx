import React, { useState } from "react"
import { Box, Button, ClickAwayListener, IconButton, Paper, Popper, Tooltip, Typography } from "@mui/material"
import { Game } from "../../game/scenes/Game"
import { DebugFloor } from "./DebugFloor"
import { DebugArena } from "./DebugArena"
import { DebugRodolfoFx } from './DebugRodolfoFx'
import { DebugGold } from "./DebugGold"
import { Code } from "@mui/icons-material"
import { DebugCharacter } from "./DebugCharacter"
import { DebugItems } from "./DebugItems"
import { DebugSpeed } from "./DebugSpeed"
import { debugMenuVersionLabel } from "./debugMenuVersion"
import { DebugPerformance } from "./DebugPerformance"
import { useCrowdScenarioState, useSoakRunnerState } from "./usePerformanceTools"

interface DebugMenuProps {
    game: Game
}

export const DebugMenu: React.FC<DebugMenuProps> = (props) => {
    const game = props.game
    const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null)
    // Manual commands would invalidate the soak's rounds (and the crowd scenario); both are cancelled from their panel.
    const soakStatus = useSoakRunnerState(game).status
    const crowdStatus = useCrowdScenarioState(game).status
    const soakRunning = soakStatus === "running" || crowdStatus === "running"

    const resetGame = () => {
        game.gameOver(false)
        closeMenu()
    }

    const resetRound = () => {
        game.resetFloor()
        closeMenu()
    }

    const closeMenu = () => {
        setAnchorEl(null)
    }

    return (
        <ClickAwayListener onClickAway={closeMenu}>
            <Box sx={{ pointerEvents: "auto" }}>
                <Tooltip title="Debug menu" placement="auto">
                    <IconButton color="inherit" onClick={(ev) => setAnchorEl(ev.currentTarget)} sx={{ alignSelf: "end" }} size="small" aria-label="Open debug menu">
                        <Code fontSize="small" />
                    </IconButton>
                </Tooltip>

                {/* Above the floating performance panel, which can overlap the menu on short screens. */}
                <Popper open={!!anchorEl} anchorEl={anchorEl} placement="auto" sx={{ zIndex: theme => theme.zIndex.drawer + 1 }}>
                    <Paper sx={{ display: "flex", flexDirection: "column", maxHeight:"85dvh",overflowY:"auto",gap: 1, padding: 1, width: { xs: 260, sm: 300 } }}>
                        <DebugRodolfoFx game={game} close={closeMenu}/>
                        {game.rodolfoDemo && <DebugSpeed game={game} closeMenu={closeMenu} />}
                        {!game.rodolfoDemo && <Box
                            component="fieldset"
                            disabled={soakRunning}
                            data-testid="debug-run-controls"
                            sx={{ border: 0, margin: 0, padding: 0, minWidth: 0, display: "flex", flexDirection: "column", gap: 1, opacity: soakRunning ? 0.5 : 1 }}
                        >
                            <DebugArena game={game} close={closeMenu}/>
                            <Button onClick={resetGame} color="error" variant="outlined" disabled={soakRunning}>
                                reset game
                            </Button>
                            <Button onClick={resetRound} disabled={soakRunning}>
                                reset round
                            </Button>
                            <Box sx={{ gap: 1 }}>
                                <DebugSpeed game={game} closeMenu={closeMenu} />

                                <DebugFloor game={game} closeMenu={closeMenu} />
                                <DebugGold game={game} closeMenu={closeMenu} />
                            </Box>
                            <DebugCharacter game={game} closeMenu={closeMenu} />
                            <DebugItems game={game} closeMenu={closeMenu} />
                        </Box>}
                        {!game.rodolfoDemo && <DebugPerformance game={game} />}
                        <Typography variant="caption" color="text.secondary" sx={{ alignSelf: "center" }}>
                            {debugMenuVersionLabel}
                        </Typography>
                    </Paper>
                </Popper>
            </Box>
        </ClickAwayListener>
    )
}
