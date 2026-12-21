import { Box, Button, Stack, Typography } from "@mui/material"
import type { ReactNode } from "react"
import { characterPortraitPath } from "../../../game/creature/visual/CreatureRigCatalog"
import { npcBadge, type LobbySeat, type LobbyView, type SeatState } from "../../../game/systems/Adventure/Lobby/AdventureLobbyView"
import { humanLimit } from "../../../game/systems/Adventure/Party/PartyLimits"

const stateColor: Record<SeatState, string> = {
    Anfitrião: "#f8be55",
    Pronto: "#7ddc8f",
    Aguardando: "#f0b56b",
    Escolhendo: "#c9b2a4",
    Reconectando: "#ff8a7a",
}

export function SectionTitle({ children }: { children: ReactNode }) {
    return (
        <Typography component="h3" sx={{ fontSize: 12, fontWeight: 700, letterSpacing: 1.5, textTransform: "uppercase", color: "#e9c68f" }}>
            {children}
        </Typography>
    )
}

const seatButton = { minHeight: 44, px: 1.25, fontSize: 12, flexShrink: 0 } as const

export function PartySeats({
    seats,
    members,
    editing,
    onAddNpc,
    onRemoveNpc,
    companions = [],
}: {
    seats: readonly LobbySeat[]
    members: number
    /** Companions of the resumed expedition: shown, never edited here. */
    companions?: LobbyView["savedCompanions"]
    /** Seat whose NPC hero is being chosen. */
    editing?: number
    onAddNpc?: (slot: number) => void
    onRemoveNpc?: (slot: number) => void
}) {
    return (
        <Stack component="section" aria-label="Grupo" sx={{ gap: 0.75 }}>
            <SectionTitle>
                Grupo · {members}/{humanLimit}
            </SectionTitle>
            <Stack component="ul" sx={{ listStyle: "none", m: 0, p: 0, gap: 0.5 }}>
                {seats.map((seat) =>
                    seat.empty ? (
                        <Box
                            component="li"
                            key={seat.slot}
                            aria-label={`Lugar ${seat.slot}`}
                            sx={{
                                display: "flex",
                                flexWrap: "wrap",
                                alignItems: "center",
                                gap: 1,
                                minHeight: 48,
                                px: 1,
                                py: 0.5,
                                borderRadius: 1.5,
                                border: "1px dashed",
                                borderColor: editing === seat.slot ? "#f8be55" : "#4b3a40",
                                color: "#9f8b84",
                                fontSize: 13,
                            }}
                        >
                            <Box component="span" sx={{ flex: 1, minWidth: 120 }}>
                                {editing === seat.slot ? "Escolha o herói do NPC" : seat.text}
                            </Box>
                            {seat.addNpc && onAddNpc && (
                                <Button size="small" variant="outlined" onClick={() => onAddNpc(seat.slot)} aria-pressed={editing === seat.slot} sx={seatButton}>
                                    Adicionar NPC
                                </Button>
                            )}
                        </Box>
                    ) : seat.npc ? (
                        <Box
                            component="li"
                            key={seat.slot}
                            aria-label={`Lugar ${seat.slot} · ${npcBadge} ${seat.heroName}`}
                            sx={{
                                display: "flex",
                                flexWrap: "wrap",
                                alignItems: "center",
                                gap: 1,
                                minHeight: 48,
                                px: 1,
                                py: 0.5,
                                borderRadius: 1.5,
                                border: "1px solid",
                                borderColor: editing === seat.slot ? "#f8be55" : "#4a5a66",
                                bgcolor: "#0f1218",
                            }}
                        >
                            <img width={40} height={40} alt="" src={`/assets/${characterPortraitPath(seat.hero)}`} style={{ imageRendering: "pixelated" }} />
                            <Stack sx={{ minWidth: 0, flex: 1 }}>
                                <Typography component="span" sx={{ fontSize: 13, fontWeight: 700, lineHeight: 1.2 }}>
                                    J{seat.slot}{" "}
                                    <Box
                                        component="span"
                                        sx={{ display: "inline", px: 0.5, borderRadius: 1, fontSize: 11, bgcolor: "#24384a", color: "#bfe3ff" }}
                                    >
                                        {npcBadge}
                                    </Box>{" "}
                                    · {seat.heroName}
                                </Typography>
                                <Typography component="span" sx={{ fontSize: 12, color: stateColor[seat.state] }}>
                                    {seat.state}
                                </Typography>
                            </Stack>
                            {seat.editable && (
                                <Stack direction="row" sx={{ gap: 0.5 }}>
                                    {onAddNpc && (
                                        <Button size="small" variant="outlined" onClick={() => onAddNpc(seat.slot)} aria-pressed={editing === seat.slot} sx={seatButton}>
                                            Trocar personagem
                                        </Button>
                                    )}
                                    {onRemoveNpc && (
                                        <Button size="small" color="error" variant="outlined" onClick={() => onRemoveNpc(seat.slot)} sx={seatButton}>
                                            Remover
                                        </Button>
                                    )}
                                </Stack>
                            )}
                        </Box>
                    ) : (
                        <Box
                            component="li"
                            key={seat.slot}
                            sx={{
                                display: "flex",
                                alignItems: "center",
                                gap: 1,
                                minHeight: 48,
                                px: 1,
                                borderRadius: 1.5,
                                border: "1px solid",
                                borderColor: seat.you ? "#f8be55" : "#60484c",
                                bgcolor: "#130d18",
                                opacity: seat.online ? 1 : 0.7,
                            }}
                        >
                            {seat.hero ? (
                                <img width={40} height={40} alt="" src={`/assets/${characterPortraitPath(seat.hero)}`} style={{ imageRendering: "pixelated" }} />
                            ) : (
                                <Box sx={{ width: 40, height: 40, borderRadius: 1, bgcolor: "#241a22" }} />
                            )}
                            <Stack sx={{ minWidth: 0, flex: 1 }}>
                                <Typography component="span" sx={{ fontSize: 13, fontWeight: 700, lineHeight: 1.2 }}>
                                    J{seat.slot}
                                    {seat.you ? " (você)" : ""}
                                    {seat.host && (
                                        <Box component="span" aria-hidden sx={{ display: "inline", ml: 0.5, color: "#f8be55" }}>
                                            ♛
                                        </Box>
                                    )}{" "}
                                    · {seat.heroName}
                                </Typography>
                                <Typography component="span" sx={{ fontSize: 12, color: stateColor[seat.state] }}>
                                    {seat.state}
                                </Typography>
                            </Stack>
                        </Box>
                    ),
                )}
            </Stack>
            {companions.length > 0 && (
                <Stack component="section" aria-label="Companheiros da expedição" sx={{ gap: 0.5, mt: 0.5 }}>
                    <SectionTitle>Companheiros da expedição · {companions.length}</SectionTitle>
                    <Stack component="ul" direction="row" sx={{ listStyle: "none", m: 0, p: 0, gap: 0.5, flexWrap: "wrap" }}>
                        {companions.map((c, i) => (
                            <Box
                                component="li"
                                key={i}
                                sx={{ display: "flex", alignItems: "center", gap: 0.5, pr: 1, borderRadius: 1.5, border: "1px solid #4a5a66", bgcolor: "#0f1218", fontSize: 12 }}
                            >
                                <img width={28} height={28} alt="" src={`/assets/${characterPortraitPath(c.hero)}`} style={{ imageRendering: "pixelated" }} />
                                {npcBadge} · {c.name}
                            </Box>
                        ))}
                    </Stack>
                </Stack>
            )}
        </Stack>
    )
}
