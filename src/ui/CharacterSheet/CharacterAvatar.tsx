import React from 'react'
import {Avatar} from '@mui/material'
import { characterPortraitPath } from '../../game/creature/visual/CreatureRigCatalog'

interface CharacterAvatarProps {
    name: string
    size: number
    variant?: "circular" | "rounded" | "square"
    highlight?: boolean
}

export const CharacterAvatar: React.FC<CharacterAvatarProps> = (props) => {
    const portrait = characterPortraitPath(props.name)
    return (
        <Avatar
            variant={props.variant}
            src={portrait ? `assets/${portrait}` : undefined}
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