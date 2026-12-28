import React, { useEffect, useState } from "react"
import { Box, ToggleButton, ToggleButtonGroup, Typography } from "@mui/material"
import { EventBus } from "../../game/tools/EventBus"
import { navigateSound } from "../../game/systems/Audio/NavigationAudio"
import { GRAPHICS_PRESET_LABELS, GRAPHICS_PRESETS, GraphicsPreset, isGraphicsPreset, loadGraphicsPreset } from "../../game/systems/Graphics/GraphicsQuality"
import {
    GET_GRAPHICS_PRESET_EVENT,
    GRAPHICS_PRESET_EVENT,
    GraphicsPresetState,
    UI_GRAPHICS_PRESET_EVENT,
} from "../../game/systems/Graphics/GraphicsQualityController"

/**
 * Graphics preset picker of the pause menu. Only emits the player's intent; the Game scene
 * applies, persists and echoes the effective state back.
 */
export const GraphicsQualitySelector: React.FC = () => {
    const [state, setState] = useState<GraphicsPresetState>(() => ({ preset: loadGraphicsPreset(), canvasLimited: false }))

    useEffect(() => {
        const onState = (next: GraphicsPresetState) => setState(next)
        EventBus.on(GRAPHICS_PRESET_EVENT, onState)
        EventBus.emit(GET_GRAPHICS_PRESET_EVENT)

        return () => {
            EventBus.off(GRAPHICS_PRESET_EVENT, onState)
        }
    }, [])

    const onChange = (_event: React.MouseEvent<HTMLElement>, value: GraphicsPreset | null) => {
        if (!isGraphicsPreset(value) || value === state.preset) return
        EventBus.emit(UI_GRAPHICS_PRESET_EVENT, value)
        navigateSound("uiSelect")
    }

    return (
        <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 0.5, width: 1 }}>
            <Typography variant="caption" sx={{ color: "text.secondary", letterSpacing: 1, textTransform: "uppercase" }}>
                Qualidade gráfica
            </Typography>
            <ToggleButtonGroup exclusive size="small" color="primary" value={state.preset} onChange={onChange} aria-label="Qualidade gráfica" sx={{ width: 1 }}>
                {GRAPHICS_PRESETS.map((preset) => (
                    <ToggleButton key={preset} value={preset} sx={{ flex: 1 }}>
                        {GRAPHICS_PRESET_LABELS[preset]}
                    </ToggleButton>
                ))}
            </ToggleButtonGroup>
            {state.canvasLimited && (
                <Typography variant="caption" sx={{ color: "text.secondary", textAlign: "center" }}>
                    Efeitos de luz e brilho indisponíveis neste dispositivo
                </Typography>
            )}
        </Box>
    )
}
