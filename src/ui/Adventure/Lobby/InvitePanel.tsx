import { Box, Button, Stack, TextField, Typography } from "@mui/material"
import { useEffect, useRef, useState } from "react"
import type { InviteView } from "../../../game/systems/Adventure/Lobby/AdventureLobbyView"
import { publicAddress } from "../../../platform/desktop"
import { SectionTitle } from "./PartySeats"
import { navigateSound } from "../../../game/systems/Audio/NavigationAudio"

// Feedback belongs to the room it was produced for; another room never shows it.
type Copy = { room: string } & ({ ok: true; text: string } | { ok: false; value: string })

export function InvitePanel({
    invite,
    code,
    onCode,
    onInvite,
    onJoin,
    busy,
}: {
    invite: InviteView
    code: string
    onCode: (code: string) => void
    onInvite: () => void
    onJoin: () => void
    busy: boolean
}) {
    const [feedback, setCopy] = useState<Copy>()
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
    const room = useRef("")
    room.current = invite.kind === "room" ? invite.code : ""
    const sequence = useRef(0)
    useEffect(() => () => {
        sequence.current++
        clearTimeout(timer.current)
    }, [invite.kind === "room" ? invite.code : ""])
    if (invite.kind === "none") return null
    async function clipboard(value: string, text: string) {
        const from = room.current
        const request = ++sequence.current
        clearTimeout(timer.current)
        let ok = true
        try {
            await navigator.clipboard.writeText(value)
        } catch {
            ok = false
        }
        // The room may have closed or been replaced while the clipboard answered.
        if (!from || room.current !== from || request !== sequence.current) return
        navigateSound(ok ? "uiConfirm" : "uiReject")
        if (ok) {
            setCopy({ room: from, ok, text })
            timer.current = setTimeout(() => setCopy(undefined), 2500)
        } else setCopy({ room: from, ok, value })
    }
    if (invite.kind === "room") {
        const copy = feedback?.room === invite.code ? feedback : undefined
        const link = publicAddress() + "#aventura=" + invite.code
        return (
            <Stack component="section" aria-label="Convite" sx={{ gap: 0.75 }}>
                <SectionTitle>Convite</SectionTitle>
                <Typography variant="body2" sx={{ color: "#d8c3b4" }}>
                    Compartilhe o código ou o link com seus amigos.
                </Typography>
                <Box
                    component="strong"
                    data-testid="room"
                    sx={{ fontFamily: "monospace", fontSize: 18, letterSpacing: 1, userSelect: "all", overflowWrap: "anywhere" }}
                >
                    {invite.code}
                </Box>
                <Stack direction="row" sx={{ gap: 0.75, flexWrap: "wrap" }}>
                    <Button variant="outlined" sx={{ minHeight: 44 }} onClick={() => clipboard(invite.code, "Código copiado")}>
                        Copiar código
                    </Button>
                    <Button variant="outlined" sx={{ minHeight: 44 }} onClick={() => clipboard(link, "Link copiado")}>
                        Copiar link
                    </Button>
                </Stack>
                <Box role="status" aria-live="polite" sx={{ minHeight: 20 }}>
                    {copy?.ok && (
                        <Typography variant="body2" color="success.light">
                            {copy.text}
                        </Typography>
                    )}
                </Box>
                {copy && !copy.ok && (
                    <Stack sx={{ gap: 0.5 }}>
                        <Typography variant="body2" color="warning.light">
                            Não foi possível copiar. Selecione e copie manualmente:
                        </Typography>
                        <TextField
                            size="small"
                            label="Copie manualmente"
                            value={copy.value}
                            autoFocus
                            onFocus={(e) => e.target.select()}
                            slotProps={{ htmlInput: { readOnly: true } }}
                        />
                    </Stack>
                )}
            </Stack>
        )
    }
    return (
        <Stack component="section" aria-label="Convite" sx={{ gap: 0.75 }}>
            <SectionTitle>Jogar com amigos</SectionTitle>
            <Button variant="outlined" sx={{ minHeight: 44 }} disabled={!invite.enabled} onClick={onInvite}>
                Convidar amigos
            </Button>
            <Stack direction="row" sx={{ gap: 0.75 }}>
                <TextField
                    label="Código da sala"
                    size="small"
                    value={code}
                    disabled={!invite.enabled && !!invite.reason}
                    onChange={(e) => onCode(e.target.value)}
                    sx={{ flex: 1, minWidth: 0 }}
                />
                <Button sx={{ minHeight: 44 }} disabled={!invite.enabled || busy} onClick={onJoin}>
                    Entrar com código
                </Button>
            </Stack>
            {invite.reason && (
                <Typography variant="body2" color="warning.light">
                    {invite.reason}
                </Typography>
            )}
        </Stack>
    )
}
