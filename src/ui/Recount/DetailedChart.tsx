import React from "react"
import { Badge, Box, Divider, Typography } from "@mui/material"
import { characterDisplayName } from "../../game/creature/CharacterDisplayName"
import type { DamageMeterSnapshot, DamageSourceSnapshot, HealingMeterSnapshot, HealingSourceSnapshot } from "../../game/tools/DamageChart"
import { CharacterAvatar } from "../CharacterSheet/CharacterAvatar"
import { TftDamageBar } from "./RecountChart"

interface DetailedChartProps {
    meter: DamageMeterSnapshot | HealingMeterSnapshot
    highest_damage: number
    levelColor: string
}

export const DetailedChart: React.FC<DetailedChartProps> = (props) => {
    const character = props.meter.character
    const details: readonly (DamageSourceSnapshot | HealingSourceSnapshot)[] = props.meter.details

    const highestAbility = details.reduce((h, a) => (a.total > h ? a.total : h), 0) || 0

    return (
        <Box sx={{ flexDirection: "column", gap: 1 }}>
            <Box sx={{ alignItems: "center", gap: 1 }}>
                <Badge
                    badgeContent={`${character.level}`}
                    slotProps={{ badge: { sx: { bgcolor: props.levelColor, color: "background.default", fontWeight: "bold" } } }}
                >
                    <CharacterAvatar name={character.name} size={30} />
                </Badge>
                <Typography variant="subtitle2">{characterDisplayName(character.name)}</Typography>
            </Box>

            {details
                .slice()
                .sort((a, b) => b.total - a.total)
                .map((ability) => (
                    <Box key={ability.name} sx={{ flexDirection: "column" }}>
                        <Typography variant="caption" fontSize={10} sx={{ textAlign: "left" }}>
                            {ability.name}
                        </Typography>
                        <Box sx={{ gap: 1, alignItems: "center", width: 1, whiteSpace: "normal" }}>
                            <Box sx={{ flex: 1 }}>
                                <TftDamageBar
                                    physical={"physical" in ability ? ability.physical : 0}
                                    magical={"magical" in ability ? ability.magical : 0}
                                    trueDmg={"true" in ability ? ability.true : 0}
                                    healed={"healed" in ability ? ability.healed : 0}
                                    shielded={"shielded" in ability ? ability.shielded : 0}
                                    highest={highestAbility}
                                    total={ability.total}
                                />
                            </Box>

                            <Typography variant="caption" fontSize={10} sx={{ textAlign: "right" }}>
                                {Math.round(ability.total)}
                            </Typography>
                        </Box>

                        <Divider sx={{ mt: 1 }} />
                    </Box>
                ))}
        </Box>
    )
}
