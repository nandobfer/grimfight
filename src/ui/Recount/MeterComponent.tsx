import { memo, useMemo } from "react"
import { Badge, Box, MenuItem, Tooltip, Typography } from "@mui/material"
import type { DamageMeterSnapshot, HealingMeterSnapshot } from "../../game/tools/DamageChart"
import { CharacterAvatar } from "../CharacterSheet/CharacterAvatar"
import { colorFromLevel, convertColorToString } from "../../game/tools/RarityColors"
import { TftDamageBar } from "./RecountChart"
import { DetailedChart } from "./DetailedChart"

interface MeterComponentProps {
    meter: DamageMeterSnapshot | HealingMeterSnapshot
    highest_damage: number
}

// Snapshots are immutable and unchanged rows keep their reference, so shallow props comparison skips them.
export const MeterComponent = memo(({ meter, highest_damage }: MeterComponentProps) => {
    const levelColor = useMemo(() => convertColorToString(colorFromLevel(meter.character.level)), [meter.character.level])

    return (
        <Tooltip title={<DetailedChart meter={meter} highest_damage={highest_damage} levelColor={levelColor} />} placement="right" arrow>
            <MenuItem sx={{ display: "flex", gap: 1, alignItems: "center", width: 1, whiteSpace: "normal", px: 1 }}>
                <Badge
                    variant="dot"
                    badgeContent={``}
                    slotProps={{ badge: { sx: { bgcolor: levelColor, color: "background.default", fontWeight: "bold" } } }}
                >
                    <CharacterAvatar name={meter.character.name} size={20} />
                </Badge>

                <Box sx={{ flex: 1 }}>
                    <TftDamageBar
                        physical={"physical" in meter ? meter.physical : 0}
                        magical={"magical" in meter ? meter.magical : 0}
                        trueDmg={"true" in meter ? meter.true : 0}
                        healed={"healed" in meter ? meter.healed : 0}
                        shielded={"shielded" in meter ? meter.shielded : 0}
                        highest={highest_damage}
                        total={meter.total} // optional; keeps scaling consistent with your total
                    />
                </Box>

                <Typography variant="caption" fontSize={10} sx={{ textAlign: "right" }}>
                    {Math.round(meter.total)}
                </Typography>
            </MenuItem>
        </Tooltip>
    )
})
