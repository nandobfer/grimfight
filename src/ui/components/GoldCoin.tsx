import { coin } from "../../game/ui/CounterAssets"
import { versionRuntimeAsset } from "../../game/creature/visual/runtimeAssetUrl"
import React from "react"
import { Box, keyframes, Typography } from "@mui/material"

const spin = keyframes`to { background-position: ${(coin.frames / (coin.frames - 1)) * 100}% 0; }`
const visuallyHidden: React.CSSProperties = { position: "absolute", width: 1, height: 1, overflow: "hidden", clipPath: "inset(50%)", whiteSpace: "nowrap" }

interface GoldCoinProps {
    size?: number
    quantity: number
    fontSize?: number
    reverted?: boolean
    price?: boolean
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
            <Typography component={props.price ? "span" : "h5"} variant="h5" fontWeight={"bold"} fontSize={props.fontSize} color="warning">
                {props.price && <span style={visuallyHidden}>Preço: </span>}
                {props.quantity}
                {props.price && <span style={visuallyHidden}> de ouro</span>}
            </Typography>
        </Box>
    )
}
