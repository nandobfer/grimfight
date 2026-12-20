import React from "react"
import { Box, Button, Paper, Typography } from "@mui/material"
import { Augment } from "../../game/systems/Augment/Augment"
import { renderTokensDescription } from "../../game/tools/TokenizedText"
import { Refresh } from "@mui/icons-material"

interface AugmentCardProps {
    augment: Augment
    canReroll: boolean
    onReroll: () => void
    onChoose: (augment: Augment) => void
}

export const AugmentCard: React.FC<AugmentCardProps> = (props) => {
    const { augment } = props

    return (
        <Box sx={{ flexDirection: "column", gap: 1 }}>
            <Button sx={{ padding: 0, flexShrink: 0 }} onClick={() => props.onChoose(augment)} variant="outlined">
                <Paper sx={{ flexDirection: "column", gap: 1, padding: 1, width: 'min(300px, calc(75vw - 22px))', minHeight: 100 }} elevation={5}>
                    <Typography variant="body1" fontWeight={"bold"} color="primary">
                        {augment.name}
                    </Typography>
                    <Typography variant="body2">{renderTokensDescription(augment.descriptionValues, augment.description)}</Typography>
                </Paper>
            </Button>
            <Button aria-label={`Trocar melhoria: ${augment.name}`} variant="outlined" disabled={!props.canReroll} onClick={props.onReroll}>
                <Refresh />
            </Button>
        </Box>
    )
}
