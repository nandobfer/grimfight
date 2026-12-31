import React, { useState } from "react"
import { Box, Button } from "@mui/material"
import { Sinergizer } from "../../game/systems/Items/artifact/Sinergizer"
import { Game } from "../../game/scenes/Game"
import { DebugFloor } from "./DebugFloor"
import { DebugArena } from "./DebugArena"
import { DebugRodolfoFx } from "./DebugRodolfoFx"
import { DebugNeryssa } from "./DebugNeryssa"
import { DebugGold } from "./DebugGold"
import { DebugMenuPanel } from "./DebugMenuPanel"
import { DebugCharacter } from "./DebugCharacter"
import { DebugItems } from "./DebugItems"
import { DebugSpeed } from "./DebugSpeed"
import { DebugPerformance } from "./DebugPerformance"
import { useCrowdScenarioState, useSoakRunnerState } from "./usePerformanceTools"

interface DebugMenuProps {
    game: Game
}

export const DebugMenu: React.FC<DebugMenuProps> = (props) => {
    const game = props.game
    const [open, setOpen] = useState(false)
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
        setOpen(false)
    }

    return (
        <DebugMenuPanel open={open} show={() => setOpen(true)} close={closeMenu}>
            {!game.rodolfoDemo && <DebugNeryssa game={game} close={closeMenu} />}
            {!game.tideDemo && <DebugRodolfoFx game={game} close={closeMenu} />}
            {(game.rodolfoDemo || game.tideDemo) && <DebugSpeed game={game} closeMenu={closeMenu} />}
            {!game.rodolfoDemo && !game.tideDemo && (
                <Box
                    component="fieldset"
                    disabled={soakRunning}
                    data-testid="debug-run-controls"
                    sx={{
                        border: 0,
                        margin: 0,
                        padding: 0,
                        minWidth: 0,
                        display: "flex",
                        flexDirection: "column",
                        gap: 1,
                        opacity: soakRunning ? 0.5 : 1,
                    }}
                >
                    <DebugArena game={game} close={closeMenu} />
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
                    <Button disabled={!game.canPrepare()} onClick={() => {
                        if (!game.canPrepare()) return
                        for (let i = 0; i < 2; i++) game.addItemToBag(new Sinergizer(game, undefined, false, "Deatheater"))
                        game.saveProgress()
                    }}>2 Sinergizers · Deatheater</Button>
                    <DebugItems spawn={(key) => game.spawnItem(key)} />
                </Box>
            )}
            {!game.rodolfoDemo && !game.tideDemo && <DebugPerformance game={game} />}
        </DebugMenuPanel>
    )
}
