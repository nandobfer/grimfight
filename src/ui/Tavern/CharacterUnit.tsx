import React, { useMemo } from "react"
import { Box, Button, Chip } from "@mui/material"
import { CharacterDto } from "../../game/creature/character/Character"
import { Tavern } from "../../game/systems/Tavern"
import { CharacterStore } from "../../game/creature/character/CharacterStore"
import { colorFromLevel, convertColorToString } from "../../game/tools/RarityColors"
import { useGameState } from "../hooks/useGameState"
import { usePhaserDragBridge } from "../CharacterStoreDrawer/BenchItem"

interface CharacterUnitProps {
    character: CharacterDto
    tavern: Tavern
    store: CharacterStore
    summonedCharactersLength: number
}

export const CharacterUnit: React.FC<CharacterUnitProps> = (props) => {
    const levelColor = useMemo(() => convertColorToString(colorFromLevel(props.character.level)), [props.character.level])
    const fighting = useGameState(props.tavern.scene.state) === "fighting"
    const { startDrag, startDragTouch, dragging } = usePhaserDragBridge()

    return (
        <Box sx={{ alignItems: "center", justifyContent: "space-between" }}>
            <Chip
                disabled={fighting}
                onPointerDown={(e) => !fighting && startDrag(props.character, e)}
                onTouchStart={(e) => !fighting && startDragTouch(props.character, e)}
                label={`⠿ Lv ${props.character.level}`}
                sx={{ touchAction: "none", cursor: "grab", opacity: dragging ? 0.4 : 1, bgcolor: levelColor, color: "background.default", fontWeight: "bold" }}
                size="small"
            />

            <Box>
                <Button size="small" color="warning" disabled={fighting} onClick={() => props.tavern.bench.sell(props.character.id)}>
                    Sell: {props.store.getCost(props.character.level)}g
                </Button>
                <Button
                    size="small"
                    disabled={fighting || props.summonedCharactersLength >= props.tavern.scene.playerTeam.maxBoardWith({ adding: props.character })}
                    onClick={() => props.tavern.bench.summon(props.character.id)}
                >
                    Summon
                </Button>
            </Box>
        </Box>
    )
}
