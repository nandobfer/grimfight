import { Box, Stack, Typography } from "@mui/material"
import type { ReactNode } from "react"
import { characterPortraitPath } from "../../../game/creature/visual/CreatureRigCatalog"
import type { LobbySeat, SeatState } from "../../../game/systems/Adventure/Lobby/AdventureLobbyView"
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

export function PartySeats({ seats, members }: { seats: readonly LobbySeat[]; members: number }) {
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
                            sx={{ display: "flex", alignItems: "center", minHeight: 48, px: 1, borderRadius: 1.5, border: "1px dashed #4b3a40", color: "#9f8b84", fontSize: 13 }}
                        >
                            {seat.text}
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
        </Stack>
    )
}
