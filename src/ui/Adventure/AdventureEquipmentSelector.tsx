import { Button, Stack } from "@mui/material"
import type { PartyView } from "../../game/systems/Adventure/Party/AdventureParty"
import { allyLabel } from "../../game/systems/Adventure/Economy/AdventureItemTargets"
import { CharacterAvatar } from "../CharacterSheet/CharacterAvatar"

export function AdventureEquipmentSelector({ party, focus, onSelect }: { party: PartyView; focus?: string; onSelect: (id?: string) => void }) {
    return (
        <Stack direction="row" gap={0.5} flexWrap="wrap">
            {party.rows
                .filter((r) => !r.human || r.name === party.local)
                .map((r) => {
                    const id = r.human ? undefined : r.id
                    return (
                        <Button
                            key={r.id}
                            data-ally={r.id}
                            aria-pressed={focus === id}
                            onClick={() => onSelect(id)}
                            sx={{
                                flex: "1 0 75px",
                                p: 0.5,
                                textTransform: "none",
                                fontSize: 11,
                                lineHeight: 1.3,
                                flexDirection: "column",
                                border: focus === id ? "1px solid #ffcc69" : "1px solid #584034",
                                background: `linear-gradient(to right,#24503b ${(100 * r.hp) / r.max}%,#271b24 0)`,
                            }}
                        >
                            <CharacterAvatar name={r.name} size={28} />
                            {r.human ? "Você" : allyLabel(r.name, r.id)}
                            <span>
                                {r.hp}/{r.max}
                            </span>
                        </Button>
                    )
                })}
        </Stack>
    )
}
