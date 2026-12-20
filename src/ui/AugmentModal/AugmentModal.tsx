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
    const [slots, setSlots] = useState<{ augment: Augment; canReroll: boolean }[]>([])
    // an augment resets the team: it can only be chosen during preparation
    const fighting = useGameState(props.team.scene.state) === "fighting"

    const handleClose = () => {
        setOpen(false)
    }

    const dropOffer = () => {
        setOpen(false)
        setSlots([])
    }

    const onReroll = (index: number, current: Augment) => {
        const replacement = props.team.scene.rerollAugment(index, current)
        if (!replacement) return
        setSlots(previous => previous.map((slot, i) => i === index ? { augment: replacement, canReroll: false } : slot))
    }

    const onChoose = (augment: Augment) => {
        // The scene validates the offer and applies the augment once.
        if (props.team.scene.chooseAugment(augment)) {
            dropOffer()
            return
        }
        // refused because the offer is no longer valid (not because of combat): drop it
        if (!props.team.scene.hasAugmentOffer()) dropOffer()
    }

    useEffect(() => {
        const handler = (augments: Augment[], rerolled: readonly number[] = []) => {
            setOpen(true)
            setSlots(augments.map((augment, index) => ({ augment, canReroll: !rerolled.includes(index) })))
        }

        EventBus.on("choose-augment", handler)
        // next floor, new or reloaded run: the scene dropped the offer
        EventBus.on("choice-offers-expired", dropOffer)
        EventBus.emit("ui-augment")
        return () => {
            EventBus.off("choose-augment", handler)
            EventBus.off("choice-offers-expired", dropOffer)
        }
    }, [])

    return (
        <>
            {slots.length > 0 && (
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
                        maxHeight: "calc(var(--usable) * .75)",
                        overscrollBehavior: 'contain',
                        overflow: "auto",
                        margin: -2,
                        padding: 2,
                        flexDirection: isMobile ? "column" : "row",
                    }}
                >
                    {slots.map(({ augment, canReroll }, index) => (
                        <AugmentCard
                            key={index}
                            augment={augment}
                            canReroll={canReroll}
                            onReroll={() => onReroll(index, augment)}
                            onChoose={onChoose}
                        />
                    ))}
                </Box>
            </Dialog>
        </>
    )
}
