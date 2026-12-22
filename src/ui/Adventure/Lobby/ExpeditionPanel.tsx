import { Accordion, AccordionDetails, AccordionSummary, Box, Button, Stack, TextField, Typography } from "@mui/material"
import { ExpandMore } from "@mui/icons-material"
import { versionRuntimeAsset } from "../../../game/creature/visual/runtimeAssetUrl"
import { previewPath } from "../../../game/systems/Arena/ArenaCanvas"
import { dungeonChoices } from "../../../game/systems/Adventure/Dungeon/DungeonThemeRegistry"
import { presets, type Config } from "../../../game/systems/Adventure/Dungeon/DungeonGenerator"
import type { ConfigView } from "../../../game/systems/Adventure/Lobby/AdventureLobbyView"
import { OptionGroup } from "./OptionGroup"
import { SectionTitle } from "./PartySeats"

const sizes = Object.keys(presets) as Config["size"][]

export function ExpeditionPanel({
    config,
    preview,
    shared,
    onConfigure,
    onShared,
}: {
    config: ConfigView
    preview: boolean
    shared: boolean
    onConfigure: (size: Config["size"], seed: string, theme?: Config["theme"]) => void
    onShared: () => void
}) {
    if (!config.editable)
        return (
            <Stack component="section" aria-label="Expedição" sx={{ gap: 0.75 }}>
                <SectionTitle>Expedição</SectionTitle>
                <Stack direction="row" sx={{ gap: 1, alignItems: "center" }}>
                    <img width={88} height={56} alt="" style={{ objectFit: "cover", borderRadius: 6 }} src={versionRuntimeAsset(`/assets/${previewPath(config.theme, "classic")}`)} />
                    <Stack>
                        <Typography sx={{ fontWeight: 700 }}>{config.dungeon}</Typography>
                        <Typography variant="body2" sx={{ color: "#d8c3b4" }}>
                            Tamanho {config.sizeLabel} · Seed {config.seed || "aleatória"}
                        </Typography>
                    </Stack>
                </Stack>
                {config.source && (
                    <Typography variant="caption" sx={{ color: "#bfa99c" }}>
                        {config.source}
                    </Typography>
                )}
            </Stack>
        )
    return (
        <Stack component="section" aria-label="Expedição" sx={{ gap: 1 }}>
            <SectionTitle>Masmorra</SectionTitle>
            <OptionGroup
                label="Masmorra"
                value={config.theme}
                onChange={(theme) => onConfigure(config.size, config.seed, theme)}
                options={dungeonChoices.map(({ id, label }) => ({
                    id,
                    label: (
                        <Stack sx={{ alignItems: "center", gap: 0.25, py: 0.5, pointerEvents: "none" }}>
                            <img src={versionRuntimeAsset(`/assets/${previewPath(id, "classic")}`)} width={76} height={48} style={{ objectFit: "cover", borderRadius: 4 }} alt="" />
                            {label}
                        </Stack>
                    ),
                }))}
                sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(88px, 1fr))" }}
                itemSx={{ px: 0.5, fontSize: 12 }}
            />
            <SectionTitle>Tamanho</SectionTitle>
            <OptionGroup
                label="Tamanho"
                value={config.size}
                onChange={(size) => onConfigure(size, config.seed)}
                options={sizes.map((size) => ({ id: size, label: presets[size].label }))}
                itemSx={{ flex: 1 }}
            />
            <Accordion disableGutters sx={{ display: "block", flexShrink: 0, bgcolor: "transparent", boxShadow: "none", border: "1px solid #3d2d33", borderRadius: 1.5, "&::before": { display: "none" } }}>
                <AccordionSummary expandIcon={<ExpandMore />} sx={{ minHeight: 44 }}>
                    <Typography variant="body2">Opções avançadas</Typography>
                </AccordionSummary>
                <AccordionDetails sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
                    <Stack direction="row" sx={{ gap: 1, alignItems: "flex-start" }}>
                        <TextField
                            size="small"
                            label="Seed"
                            placeholder="Aleatória"
                            sx={{ flex: 1, minWidth: 0 }}
                            value={config.seed}
                            error={!config.validSeed}
                            helperText={config.validSeed ? "Vazia sorteia uma nova masmorra" : "Use de 0 a 4294967295"}
                            onChange={(e) => onConfigure(config.size, e.target.value)}
                        />
                        <Button sx={{ minHeight: 40 }} onClick={() => onConfigure(config.size, String(crypto.getRandomValues(new Uint32Array(1))[0]))}>
                            Nova seed
                        </Button>
                    </Stack>
                    {preview && (
                        <Box>
                            <Button variant={shared ? "contained" : "outlined"} onClick={onShared}>
                                Prévia · Humanos com trait comum
                            </Button>
                        </Box>
                    )}
                </AccordionDetails>
            </Accordion>
        </Stack>
    )
}
