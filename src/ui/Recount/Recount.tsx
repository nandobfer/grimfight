import React, { useState } from "react"
import { Box, IconButton, Tooltip } from "@mui/material"
import { Assessment, Close } from "@mui/icons-material"
import { Game } from "../../game/scenes/Game"
import { RecountPanel } from "./RecountPanel"

interface RecountProps {
    game: Game
}

/** Toggle only: the meter is subscribed (and receives snapshots) while the panel is open. */
export const Recount: React.FC<RecountProps> = (props) => {
    const [expanded, setExpanded] = useState(false)

    return (
        <Box sx={{ display: "flex", flexDirection: "column", alignItems: "flex-end", pointerEvents: "auto" }}>
            <Tooltip title={expanded ? "Recolher gráfico" : "Expandir gráfico"} placement="auto">
                <IconButton color="inherit" size="small" onClick={() => setExpanded((value) => !value)} aria-label={expanded ? "Collapse damage chart" : "Expand damage chart"}>
                    {expanded ? <Close fontSize="small" /> : <Assessment fontSize="small" />}
                </IconButton>
            </Tooltip>

            {expanded && <RecountPanel game={props.game} />}
        </Box>
    )
}
