import React, { useMemo } from "react"
import { Paper, ToggleButton, ToggleButtonGroup, Tooltip } from "@mui/material"
import { Add, Bolt } from "@mui/icons-material"
import { Game } from "../../game/scenes/Game"
import type { RecountSnapshot } from "../../game/tools/DamageChart"
import { type SceneStore, useSceneStore } from "../hooks/useSceneStore"
import { GroupChart } from "./DamageChart"

export type RecountType = "damage" | "heal"

interface RecountPanelProps {
    game: Game
    recountType: RecountType
    onRecountTypeChange: (type: RecountType) => void
}

const selectRecount = (game: Game): SceneStore<RecountSnapshot> => game.playerTeam.damageChart

/** Mounted only while the Recount is open, so a collapsed meter has no subscription at all. */
export const RecountPanel: React.FC<RecountPanelProps> = ({ game, recountType, onRecountTypeChange }) => {
    const snapshot = useSceneStore(game, selectRecount)

    const highestDamage = useMemo(() => snapshot.damage.reduce((h, m) => (m.total > h ? m.total : h), 0), [snapshot.damage])
    const highestHealing = useMemo(() => snapshot.healing.reduce((h, m) => (m.total > h ? m.total : h), 0), [snapshot.healing])

    return (
        <Paper sx={{ display: "flex", flexDirection: "column", bgcolor: "#ffffff05", width: { xs: 132, sm: 150 } }} elevation={1}>
            <ToggleButtonGroup size="small" value={recountType} exclusive onChange={(_, v: RecountType | null) => v && onRecountTypeChange(v)} sx={{ mb: 1 }}>
                <Tooltip title="Damage Chart" arrow placement="top">
                    <ToggleButton value="damage" sx={{ flex: 1 }}>
                        <Bolt fontSize="small" />
                    </ToggleButton>
                </Tooltip>
                <Tooltip title="Healing Chart" arrow placement="top">
                    <ToggleButton value="heal" sx={{ flex: 1 }}>
                        <Add fontSize="small" />
                    </ToggleButton>
                </Tooltip>
            </ToggleButtonGroup>

            {recountType === "damage" && <GroupChart charts={snapshot.damage} highestvalue={highestDamage} />}
            {recountType === "heal" && <GroupChart charts={snapshot.healing} highestvalue={highestHealing} />}
        </Paper>
    )
}
