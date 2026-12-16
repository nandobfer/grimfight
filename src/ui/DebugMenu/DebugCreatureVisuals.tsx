import React, { useState } from "react"
import { Box, Button, FormControlLabel, Switch, Typography } from "@mui/material"
import { Game } from "../../game/scenes/Game"
import { RIG_ATLAS_MIGRATIONS, loadLegacyCreatureVisuals } from "../../game/creature/visual/CreatureVisualMigration"
import { canSwitchCreatureVisuals, legacyCreatureVisualsChanged, switchCreatureVisuals } from "../../game/creature/visual/CreatureVisualSwitch"
import { useGameState } from "../hooks/useGameState"

interface DebugCreatureVisualsProps {
    game: Game
    /** A soak or crowd session owns the run. */
    debugSessionRunning: boolean
}

/**
 * Rig atlas pilots (GRI-36): plays a migrated creature with its legacy visual again. Applying saves
 * the run and reloads the page; saves never store the visual, so the run comes back unchanged.
 */
export const DebugCreatureVisuals: React.FC<DebugCreatureVisualsProps> = (props) => {
    const { game } = props
    const state = useGameState(game.state)
    const [legacy, setLegacy] = useState<Set<string>>(() => loadLegacyCreatureVisuals())
    const switchable = canSwitchCreatureVisuals({ state, isDebugSessionActive: () => props.debugSessionRunning || game.isDebugSessionActive() })
    const changed = legacyCreatureVisualsChanged(legacy)

    const toggle = (name: string, useLegacy: boolean) => {
        setLegacy((current) => {
            const next = new Set(current)
            if (useLegacy) next.add(name)
            else next.delete(name)
            return next
        })
    }

    const apply = () => {
        switchCreatureVisuals(
            {
                state: game.state,
                isDebugSessionActive: () => game.isDebugSessionActive(),
                saveRun: () => {
                    game.playerTeam.saveCurrentCharacters()
                    game.saveProgress()
                },
            },
            legacy,
            { reload: () => window.location.reload() }
        )
    }

    return (
        <Box data-testid="debug-creature-visuals" sx={{ display: "flex", flexDirection: "column" }}>
            <Typography variant="caption" color="text.secondary">
                visual anterior (pilotos do rig)
            </Typography>
            {RIG_ATLAS_MIGRATIONS.map((migration) => (
                <FormControlLabel
                    key={migration.name}
                    control={<Switch size="small" checked={legacy.has(migration.name)} disabled={!switchable} onChange={(_, checked) => toggle(migration.name, checked)} />}
                    label={`${migration.name} (${migration.legacy.toUpperCase()})`}
                    slotProps={{ typography: { variant: "body2" } }}
                />
            ))}
            <Button size="small" onClick={apply} disabled={!switchable || !changed}>
                aplicar e recarregar
            </Button>
        </Box>
    )
}
