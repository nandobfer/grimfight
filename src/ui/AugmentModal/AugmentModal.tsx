import React, { useEffect, useState } from "react"
import { Box, Button, Dialog, useMediaQuery } from "@mui/material"
import { PlayerTeam } from "../../game/creature/character/PlayerTeam"
import { Augment } from "../../game/systems/Augment/Augment"
import { EventBus } from "../../game/tools/EventBus"
import { AugmentCard } from "./AugmentCard"
import { useGameState } from "../hooks/useGameState"

interface AugmentModalProps {
    team: PlayerTeam
}

export const AugmentModal: React.FC<AugmentModalProps> = (props) => {
    const isMobile = useMediaQuery("(orientation: portrait)")

    const [open, setOpen] = useState(false)
    const [augments, setAugments] = useState<Augment[]>([])
    const [augmentAvailable, setAugmentAvailable] = useState(false)
    // an augment resets the team: it can only be chosen during preparation
    const fighting = useGameState(props.team.scene.state) === "fighting"

    const handleClose = () => {
        setOpen(false)
    }

    const onChoose = (augment: Augment) => {
        // The scene validates the offer and applies the augment once.
        if (!props.team.scene.chooseAugment(augment)) return
        handleClose()
        setAugmentAvailable(false)
    }

    useEffect(() => {
        const handler = (augments: Augment[]) => {
            setOpen(true)
            setAugmentAvailable(true)
            setAugments(augments)
        }

        EventBus.on("choose-augment", handler)
        EventBus.emit("ui-augment")
        return () => {
            EventBus.off("choose-augment", handler)
        }
    }, [])

    return (
        <>
            {augmentAvailable && (
                <Button
                    variant="outlined"
                    sx={{
                        pointerEvents: "auto",
                        animation: "shinyPulse 2s ease-in-out infinite",
                        boxShadow: "0 0 15px rgba(76, 175, 80, 0.6)",
                        "@keyframes shinyPulse": {
                            "0%, 100%": {
                                boxShadow: "0 0 15px rgba(76, 175, 80, 0.6), 0 0 25px rgba(76, 175, 80, 0.4)",
                            },
                            "50%": {
                                boxShadow: "0 0 25px rgba(76, 175, 80, 0.9), 0 0 40px rgba(76, 175, 80, 0.6), 0 0 60px rgba(76, 175, 80, 0.3)",
                            },
                        },
                        "&:hover": {
                            animation: "none",
                            boxShadow: "0 0 20px rgba(76, 175, 80, 0.8)",
                        },
                    }}
                    onClick={() => setOpen(true)}
                    disabled={fighting}
                    color="success"
                >
                    Available Augment!
                </Button>
            )}

            <Dialog open={open && !fighting} onClose={handleClose} slotProps={{ paper: { elevation: 0, style: { backgroundColor: "transparent" } } }}>
                <Box
                    sx={{
                        gap: 1,
                        maxWidth: "75vw",
                        maxHeight: "75vh",
                        overflow: "auto",
                        margin: -2,
                        padding: 2,
                        flexDirection: isMobile ? "column" : "row",
                    }}
                >
                    {augments.map((augment, index) => (
                        <AugmentCard augment={augment} key={augment.name + index.toString()} onChoose={onChoose} />
                    ))}
                </Box>
            </Dialog>
        </>
    )
}
