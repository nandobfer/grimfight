import React, { useEffect, useState } from "react"
import { Box, Button, Dialog } from "@mui/material"
import { Game } from "../../game/scenes/Game"
import { EventBus } from "../../game/tools/EventBus"
import { Logo } from "../components/Logo"
import { RecordHistory } from "./RecordHistory/RecordHistory"
import { FullscreenButton } from "../Desktop/DesktopMenu"
import { GraphicsQualitySelector } from "./GraphicsQualitySelector"
import { AudioSettingsDialog } from "../Audio/AudioSettingsDialog"
import { navigateSound, navigation } from "../../game/systems/Audio/NavigationAudio"

interface GameMenuProps {
    game: Game
}

export const GameMenu: React.FC<GameMenuProps> = (props) => {
    const [showMenu, setShowMenu] = useState(false)

    const closeMenu = () => {
        if (showMenu) navigateSound("uiClose")
        setShowMenu(false)
        // EventBus.emit('unpause')
        props.game.game.resume()
    }

    const quitToMenu = () => {
        if (props.game.state === "idle") {
            props.game.playerTeam.saveCurrentCharacters()
        }
        props.game.saveProgress()
        navigation.returnToMenu("uiBack")
        props.game.disposeSceneBindings()
        props.game.game.resume()
        setShowMenu(false)
        EventBus.emit("quit-to-menu")
    }

    useEffect(() => {
        const openMenu = () => {
            if (!showMenu) navigateSound("uiOpen")
            setShowMenu(true)
        }
        EventBus.on("open-menu", openMenu)
        return () => {
            EventBus.off("open-menu", openMenu)
        }
    }, [showMenu])

    return (
        <Dialog
            open={showMenu}
            onClose={closeMenu}
            slotProps={{
                backdrop: { sx: { backdropFilter: "blur(2px)" } },
                paper: { elevation: 0, sx: { alignItems: "center", padding: { xs: 2, sm: 3 }, margin: { xs: 1, sm: 4 }, width: { xs: "calc(100% - 16px)", sm: "auto" } } },
            }}
        >
            <Logo size={{ xs: 180, sm: 360 }} />
            <Box sx={{ display: "flex", flexDirection: "column", gap: 1, width: { xs: 1, sm: "auto" } }}>
                <GraphicsQualitySelector />
                <AudioSettingsDialog />
                <FullscreenButton variant="outlined" />
                <RecordHistory game={props.game} buttonLabel="Histórico" />
                <Button variant="outlined" color="secondary" onClick={quitToMenu}>
                    Sair
                </Button>
                <Button variant="outlined" onClick={closeMenu}>
                    Fechar Menu
                </Button>
            </Box>
        </Dialog>
    )
}
