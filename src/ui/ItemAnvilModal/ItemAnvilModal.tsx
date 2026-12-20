import React, { useEffect, useState } from "react"
import { Box, Button, Dialog, useMediaQuery } from "@mui/material"
import { EventBus } from "../../game/tools/EventBus"
import { Item } from "../../game/systems/Items/Item"
import { Game } from "../../game/scenes/Game"
import { ItemTooltipContent } from "../components/ItemTooltipContent"
import { ItemRegistry } from "../../game/systems/Items/ItemRegistry"
import { useGameState } from "../hooks/useGameState"
import type { ItemChoiceSource } from "../../game/systems/Run/RunProgression"

interface ItemAnvilModalProps {
    game: Game
}

export const ItemAnvilModal: React.FC<ItemAnvilModalProps> = (props) => {
    const isMobile = useMediaQuery("(orientation: portrait)")

    const [open, setOpen] = useState(false)
    const [offer, setOffer] = useState<{ items: Item[]; source: ItemChoiceSource; id: string }>()
    // the choice is part of the preparation: unavailable during combat (the scene refuses it too)
    const fighting = useGameState(props.game.state) === "fighting"

    const handleClose = () => {
        setOpen(false)
    }

    const dropOffer = () => {
        setOpen(false)
        setOffer(undefined)
    }

    const onChoose = (chosenItem: Item) => {
        if (!offer) return
        props.game.claimItemChoice(offer.source, offer.id, chosenItem.key)
        // The scene may already have published the next offer synchronously.
        if (!props.game.hasItemChoice()) dropOffer()
    }

    useEffect(() => {
        const handler = (items: Item[], source: ItemChoiceSource, id: string) => {
            setOpen(true)
            setOffer({ items, source, id })
        }

        EventBus.on("choose-item-anvil", handler)
        // next floor, new or reloaded run: the scene dropped the choice
        EventBus.on("choice-offers-expired", dropOffer)
        EventBus.emit("ui-anvil")
        return () => {
            EventBus.off("choose-item-anvil", handler)
            EventBus.off("choice-offers-expired", dropOffer)
        }
    }, [])

    return (
        <>
            {offer && (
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
                    Choose an item!
                </Button>
            )}

            <Dialog maxWidth={false} open={open && !fighting} onClose={handleClose} slotProps={{ paper: { elevation: 0, style: { backgroundColor: "transparent" } } }}>
                <Box
                    sx={{
                        gap: 1,
                        maxWidth: "75vw",
                        maxHeight: "calc(var(--usable) * .75)",
                        overscrollBehavior: 'contain',
                        overflow: "auto",
                        flexWrap: isMobile ? "nowrap" : "wrap",
                        justifyContent: isMobile ? 'flex-start' : 'center',
                        flexDirection: isMobile ? "column" : "row",
                    }}
                >
                    {offer?.items.map((item) => (
                        <Button
                            key={item.id}
                            color={ItemRegistry.isArtifact(item) ? "error" : "info"}
                            sx={{ padding: 0, flexShrink: 0 }}
                            variant="outlined"
                            onClick={() => onChoose(item)}
                        >
                            <ItemTooltipContent item={item} />
                        </Button>
                    ))}
                </Box>
            </Dialog>
        </>
    )
}
