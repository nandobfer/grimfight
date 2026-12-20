import React from "react"
import { Avatar, Box, Tooltip } from "@mui/material"
import { CounterItem } from "./CounterItem"
import { GoldCoin } from "../components/GoldCoin"
import { usePlayerProgress } from "../hooks/usePlayerProgress"
import { skullPath, heartPath } from "../../game/ui/CounterAssets"
import { versionRuntimeAsset } from "../../game/creature/visual/runtimeAssetUrl"

interface CountersProps {
    gameFloor: number
    playerLives: number | string
    playerGold: number
}

export function TowerCounters() {
    const progress = usePlayerProgress()
    return <Counters {...progress} />
}

export const Counters: React.FC<CountersProps> = (progress) => {
    return (
        <Box
            className="game-counters"
            sx={{ display: "flex", gap: { xs: 0.75, sm: 1 }, alignItems: "center", flexDirection: "row", pointerEvents: "auto" }}
        >
            <Tooltip title="Dungeon Floor" placement="auto">
                <Box sx={{ display: "flex", gap: { xs: 0.25, sm: 1 }, alignItems: "center" }}>
                    <Avatar
                        alt=""
                        src={versionRuntimeAsset(`assets/${skullPath}`)}
                        sx={{ width: { xs: 28, sm: 40 }, height: { xs: 28, sm: 40 }, margin: { xs: -0.5, sm: -1 } }}
                    />
                    <CounterItem value={progress.gameFloor} />
                </Box>
            </Tooltip>
            <Tooltip title="Player Health" placement="auto">
                <Box sx={{ display: "flex", gap: { xs: 0.25, sm: 1 }, alignItems: "center" }}>
                    <img alt="" width={20} height={20} src={versionRuntimeAsset(`assets/${heartPath}`)} />
                    <CounterItem value={progress.playerLives} color="error.main" />
                </Box>
            </Tooltip>
            <Tooltip title="Gold Coins" placement="auto">
                <Box id="gold-coin-counter">
                    <GoldCoin quantity={progress.playerGold} size={20} />
                </Box>
            </Tooltip>
        </Box>
    )
}
