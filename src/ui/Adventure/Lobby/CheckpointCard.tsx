import { Box, Button, Stack, Typography } from "@mui/material"
import { characterPortraitPath } from "../../../game/creature/visual/CreatureRigCatalog"
import { versionRuntimeAsset } from "../../../game/creature/visual/runtimeAssetUrl"
import { previewPath } from "../../../game/systems/Arena/ArenaCanvas"
import type { CheckpointView } from "../../../game/systems/Adventure/Lobby/AdventureLobbyView"

export function CheckpointCard({ checkpoint, onSolo, onGather }: { checkpoint: CheckpointView; onSolo: () => void; onGather: () => void }) {
    if (checkpoint.kind === "invalid")
        return (
            <Box component="section" aria-label="Continuar expedição" sx={{ p: 1, borderRadius: 1.5, border: "1px solid #7a3b3b", bgcolor: "#2a1214" }}>
                <Typography sx={{ fontWeight: 700 }}>Expedição salva indisponível</Typography>
                <Typography variant="body2">{checkpoint.text}</Typography>
            </Box>
        )
    const c = checkpoint
    return (
        <Stack
            component="section"
            aria-label="Continuar expedição"
            sx={{ gap: 0.75, p: 1, borderRadius: 1.5, border: "1px solid #f8be5566", bgcolor: "#2a1a1299" }}
        >
            <Stack direction="row" sx={{ gap: 1, alignItems: "center" }}>
                <img width={72} height={48} alt="" style={{ objectFit: "cover", borderRadius: 6 }} src={versionRuntimeAsset(`/assets/${previewPath(c.theme, "classic")}`)} />
                <Stack sx={{ minWidth: 0 }}>
                    <Typography component="h3" sx={{ fontWeight: 700, lineHeight: 1.2 }}>
                        Continuar expedição
                    </Typography>
                    <Typography variant="body2" sx={{ color: "#d8c3b4" }}>
                        Andar {c.floor}
                        {c.inProgress ? " em andamento" : ""} · Nv. {c.level}
                    </Typography>
                    <Typography variant="caption" sx={{ color: "#bfa99c" }}>
                        {c.dungeon} · {c.size} · {c.date}
                    </Typography>
                </Stack>
            </Stack>
            <Stack direction="row" sx={{ gap: 0.5, flexWrap: "wrap" }} aria-label="Heróis da expedição">
                {c.heroes.map((h) => (
                    <Stack key={h.hero} direction="row" sx={{ alignItems: "center", gap: 0.5, pr: 0.75, borderRadius: 1, bgcolor: "#130d18" }}>
                        <img width={28} height={28} alt="" src={`/assets/${characterPortraitPath(h.hero)}`} style={{ imageRendering: "pixelated", filter: h.fallen ? "grayscale(1)" : undefined }} />
                        <Typography variant="caption">
                            {h.name}
                            {h.fallen ? " · Caído" : ""}
                        </Typography>
                    </Stack>
                ))}
            </Stack>
            {c.companions.length > 0 && (
                <Typography variant="caption" sx={{ color: "#bfa99c" }}>
                    Companheiros: {c.companions.join(", ")}
                </Typography>
            )}
            <Stack direction="row" sx={{ gap: 0.75, flexWrap: "wrap" }}>
                <Button variant="contained" sx={{ minHeight: 44, flex: 1 }} disabled={!c.solo.enabled} onClick={onSolo}>
                    Continuar sozinho
                </Button>
                <Button variant="outlined" sx={{ minHeight: 44, flex: 1 }} disabled={!c.gather.enabled} onClick={onGather}>
                    Reunir grupo
                </Button>
            </Stack>
            {[c.solo.reason, c.gather.reason].filter(Boolean).map((reason) => (
                <Typography key={reason} variant="caption" color="warning.light">
                    {reason}
                </Typography>
            ))}
        </Stack>
    )
}
