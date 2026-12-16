import React from 'react'
import {Avatar} from '@mui/material'
import { characterPortraitPath, loadLegacyCreatureVisuals } from '../../game/creature/visual/CreatureVisualMigration'

// Read once per page load: switching visuals in the debug menu always reloads the page.
let legacyCreatureVisuals: ReadonlySet<string> | undefined
const pageLegacyCreatureVisuals = () => (legacyCreatureVisuals ??= loadLegacyCreatureVisuals())

interface CharacterAvatarProps {
    name: string
    size: number
    variant?: "circular" | "rounded" | "square"
    highlight?: boolean
}

export const CharacterAvatar: React.FC<CharacterAvatarProps> = (props) => {
    return (
        <Avatar
            variant={props.variant}
            src={`assets/${characterPortraitPath(props.name, pageLegacyCreatureVisuals())}`}
            sx={{
                bgcolor: props.highlight ? "info.main" : "primary.main",
                width: props.size,
                aspectRatio: 1,
                height: "auto",
                alignSelf: "center",
                pointerEvents: "none",
                color: "primary.main",
                // outline: props.highlight ? 3 : undefined,
                // outlineColor: "secondary.main",
            }}
        />
    )
}