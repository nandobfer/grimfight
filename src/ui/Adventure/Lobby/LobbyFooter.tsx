import { Box, Button, Stack, Typography } from "@mui/material"
import type { LobbyNotice, PrimaryAction } from "../../../game/systems/Adventure/Lobby/AdventureLobbyView"

const noticeColor = { error: "#ff8a7a", warning: "#f0b56b", info: "#9fc6ff" } as const

export function LobbyNotices({ notices }: { notices: readonly LobbyNotice[] }) {
    if (!notices.length) return null
    return (
        <Stack sx={{ gap: 0.25 }}>
            {notices.map((n) => (
                <Typography key={n.key} role={n.severity === "error" ? "alert" : "status"} variant="body2" sx={{ color: noticeColor[n.severity], fontWeight: 600 }}>
                    {n.text}
                </Typography>
            ))}
        </Stack>
    )
}

export function LobbyFooter({
    primary,
    notices,
    onBack,
    onPrimary,
    compact,
}: {
    primary: PrimaryAction
    notices: readonly LobbyNotice[]
    onBack: () => void
    onPrimary: () => void
    compact: boolean
}) {
    return (
        <Box
            component="footer"
            sx={{
                display: "flex",
                alignItems: "center",
                gap: compact ? 1 : 2,
                pt: 1,
                borderTop: "1px solid #3d2d33",
                flexShrink: 0,
            }}
        >
            <Button sx={{ minHeight: 44 }} onClick={onBack}>
                Voltar
            </Button>
            <Stack sx={{ flex: 1, minWidth: 0, textAlign: "center", maxHeight: compact ? 64 : 88, overflowY: "auto" }}>
                <LobbyNotices notices={notices} />
                {primary.hint && (
                    <Typography variant="body2" sx={{ color: "#d8c3b4", fontSize: compact ? 12 : 14 }}>
                        {primary.hint}
                    </Typography>
                )}
            </Stack>
            <Button variant="contained" size="large" sx={{ minHeight: 44, flexShrink: 0 }} disabled={!primary.enabled} onClick={onPrimary}>
                {primary.label}
            </Button>
        </Box>
    )
}
