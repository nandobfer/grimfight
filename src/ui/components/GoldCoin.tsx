import { coin } from "../../game/ui/CounterAssets"
import { versionRuntimeAsset } from "../../game/creature/visual/runtimeAssetUrl"
import React from "react"
import { Box, keyframes, Typography } from "@mui/material"

const spin = keyframes`to { background-position: ${(coin.frames / (coin.frames - 1)) * 100}% 0; }`

interface GoldCoinProps {
    size?: number
    quantity: number
    fontSize?: number
    reverted?: boolean
}

export const GoldCoin: React.FC<GoldCoinProps> = (props) => {
    return (
        <Box sx={{ alignItems: "center", gap: 1, flexDirection: props.reverted ? "row-reverse" : undefined }}>
            <Box
                aria-hidden
                sx={{
                    width: props.size ?? 40,
                    aspectRatio: 1,
                    flexShrink: 0,
                    backgroundImage: `url(${versionRuntimeAsset(`assets/${coin.path}`)})`,
                    backgroundSize: `${coin.frames * 100}% 100%`,
                    animation: `${spin} ${coin.frames / coin.fps}s steps(${coin.frames}) infinite`,
                }}
            />
            <Typography variant="h5" fontWeight={"bold"} fontSize={props.fontSize} color="warning">
                {props.quantity}
            </Typography>
        </Box>
    )
}
